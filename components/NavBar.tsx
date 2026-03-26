'use client';

import Link from 'next/link';
import { useState } from 'react';
import RejectionBadge from './RejectionBadge';
import { useRole } from '@/lib/role-context';

export default function NavBar() {
  const [operationsOpen, setOperationsOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const [customerOpen, setCustomerOpen] = useState(false);

  const { viewMode, setViewMode, currentAgency, isAdmin, currentCustomer, availableCustomers, setCurrentCustomer, brandColor } = useRole();

  const closeAllMenus = () => {
    setOperationsOpen(false);
    setAdminOpen(false);
    setRoleMenuOpen(false);
    setCustomerOpen(false);
  };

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

          {/* Navigation Links */}
          <div className="flex items-center space-x-1">
            <Link
              href="/demo"
              className="px-3 py-1.5 rounded text-sm font-bold bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 transition-all flex items-center gap-1 shadow-lg"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Demo
            </Link>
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
              href="/training"
              className="px-3 py-1.5 rounded text-sm font-medium bg-green-600 hover:bg-green-500 transition-colors flex items-center gap-1"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
              </svg>
              Training
            </Link>

            {/* Rejections - Always visible but promoted in user mode */}
            <Link
              href="/rejections"
              className={`px-3 py-1.5 rounded text-sm font-medium transition-colors flex items-center gap-1 ${
                !isAdmin
                  ? 'bg-red-500 hover:bg-red-600 animate-pulse'
                  : 'bg-red-600 hover:bg-red-700'
              }`}
            >
              {!isAdmin && (
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              )}
              {!isAdmin ? 'Your Rejections' : 'Rejections'}
              <RejectionBadge />
            </Link>

            {/* AI Monitor/Help */}
            <Link
              href="/ai-monitor"
              className="px-3 py-1.5 rounded text-sm font-medium bg-purple-600 hover:bg-purple-700 transition-colors flex items-center gap-1"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
              {!isAdmin ? 'AI Help' : 'AI Monitor'}
            </Link>

            {/* Operations Dropdown */}
            <div className="relative">
              <button
                onClick={() => { setOperationsOpen(!operationsOpen); setAdminOpen(false); setRoleMenuOpen(false); }}
                onBlur={() => setTimeout(() => setOperationsOpen(false), 150)}
                className="px-3 py-1.5 rounded text-sm font-medium bg-blue-600 hover:bg-blue-500 transition-colors flex items-center gap-1"
              >
                Operations
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              {operationsOpen && (
                <div className="absolute right-0 mt-1 w-44 bg-white rounded-md shadow-lg z-50">
                  <Link href="/pipeline" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">
                    Pipeline
                  </Link>
                  <Link href="/preflight" className="block px-4 py-2 text-sm text-orange-700 hover:bg-orange-50 font-medium">
                    Pre-flight
                  </Link>
                  <Link href="/pending" className="block px-4 py-2 text-sm text-amber-700 hover:bg-amber-50 font-medium">
                    Pending Messages
                  </Link>
                  <Link href="/scheduler" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">
                    Scheduler
                  </Link>
                  {isAdmin && (
                    <Link href="/mirth" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">
                      NextGen Mirth
                    </Link>
                  )}
                  {/* Architecture available to both but more prominent in user mode for training */}
                  {!isAdmin && (
                    <>
                      <div className="border-t border-gray-100 my-1"></div>
                      <Link href="/architecture" className="block px-4 py-2 text-sm text-blue-700 hover:bg-blue-50 font-medium">
                        System Training
                      </Link>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Admin Dropdown - Only visible in admin mode */}
            {isAdmin && (
              <div className="relative">
                <button
                  onClick={() => { setAdminOpen(!adminOpen); setOperationsOpen(false); setRoleMenuOpen(false); }}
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
                      AI Administration
                    </Link>
                    <div className="border-t border-gray-100 my-1"></div>
                    <Link href="/nextgen-sim" className="block px-4 py-2 text-sm text-orange-700 hover:bg-orange-50 font-medium">
                      NextGen EHR (Sim)
                    </Link>
                    <Link href="/spec-manager" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">
                      Spec Manager
                    </Link>
                    <Link href="/field-lineage" className="block px-4 py-2 text-sm text-indigo-700 hover:bg-indigo-50 font-medium">
                      Field Lineage
                    </Link>
                    <Link href="/help" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">
                      Help / Docs
                    </Link>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Side: Customer Switcher + Role Toggle */}
          <div className="flex items-center space-x-2">
            {/* Customer Switcher */}
            <div className="relative">
              <button
                onClick={() => { setCustomerOpen(!customerOpen); setOperationsOpen(false); setAdminOpen(false); setRoleMenuOpen(false); }}
                onBlur={() => setTimeout(() => setCustomerOpen(false), 150)}
                className="flex items-center gap-2 px-3 py-1.5 rounded text-sm font-medium hover:bg-white/10 transition-colors"
              >
                <span
                  className="w-3 h-3 rounded-full border-2 border-white/50 flex-shrink-0"
                  style={{ backgroundColor: brandColor }}
                />
                <span className="hidden sm:inline max-w-[140px] truncate">
                  {currentCustomer?.short_name || currentCustomer?.name || currentAgency.code}
                </span>
                <span className="sm:hidden">{currentAgency.code}</span>
                {isAdmin && availableCustomers.length > 1 && (
                  <svg className="w-3 h-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                )}
              </button>
              {customerOpen && isAdmin && availableCustomers.length > 1 && (
                <div className="absolute right-0 mt-1 w-64 bg-white rounded-md shadow-lg z-50">
                  <div className="px-4 py-2 text-xs font-medium text-gray-500 bg-gray-50 rounded-t-md">
                    SWITCH CUSTOMER
                  </div>
                  {availableCustomers.map((c) => (
                    <button
                      key={c.id}
                      onMouseDown={(e) => { e.preventDefault(); setCurrentCustomer(c); setCustomerOpen(false); }}
                      className={`w-full text-left px-4 py-2 text-sm hover:bg-gray-100 flex items-center gap-2 ${
                        currentCustomer?.id === c.id ? 'bg-blue-50 text-blue-700 font-medium' : 'text-gray-700'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full flex-shrink-0 border border-gray-200"
                        style={{ backgroundColor: c.config_json?.brand_color || '#1E40AF' }}
                      />
                      <div className="min-w-0">
                        <div className="truncate">{c.name}</div>
                        <div className="text-xs text-gray-400">{c.agency_name} &middot; {c.state_code}</div>
                      </div>
                      {currentCustomer?.id === c.id && (
                        <svg className="w-4 h-4 ml-auto text-blue-600 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                        </svg>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Role Toggle Dropdown */}
            <div className="relative">
              <button
                onClick={() => { setRoleMenuOpen(!roleMenuOpen); setOperationsOpen(false); setAdminOpen(false); }}
                onBlur={() => setTimeout(() => setRoleMenuOpen(false), 150)}
                className={`px-3 py-1.5 rounded text-sm font-medium transition-colors flex items-center gap-1 ${
                  isAdmin
                    ? 'bg-gray-700 hover:bg-gray-600'
                    : 'bg-green-600 hover:bg-green-500'
                }`}
              >
                {isAdmin ? (
                  <>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                    Admin
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                    </svg>
                    User
                  </>
                )}
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              {roleMenuOpen && (
                <div className="absolute right-0 mt-1 w-56 bg-white rounded-md shadow-lg z-50">
                  <div className="px-4 py-2 text-xs font-medium text-gray-500 bg-gray-50 rounded-t-md">
                    DEMO VIEW MODE
                  </div>
                  <button
                    onClick={() => { setViewMode('admin'); setRoleMenuOpen(false); }}
                    className={`w-full text-left px-4 py-2 text-sm hover:bg-gray-100 flex items-center gap-2 ${
                      isAdmin ? 'bg-blue-50 text-blue-700 font-medium' : 'text-gray-700'
                    }`}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                    <div>
                      <div className="font-medium">Platform Admin</div>
                      <div className="text-xs text-gray-500">Xpio / NextGen view</div>
                    </div>
                    {isAdmin && (
                      <svg className="w-4 h-4 ml-auto text-blue-600" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                      </svg>
                    )}
                  </button>
                  <button
                    onClick={() => { setViewMode('user'); setRoleMenuOpen(false); }}
                    className={`w-full text-left px-4 py-2 text-sm hover:bg-gray-100 flex items-center gap-2 ${
                      !isAdmin ? 'bg-green-50 text-green-700 font-medium' : 'text-gray-700'
                    }`}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                    </svg>
                    <div>
                      <div className="font-medium">End User</div>
                      <div className="text-xs text-gray-500">Fairfax CSB Staff view</div>
                    </div>
                    {!isAdmin && (
                      <svg className="w-4 h-4 ml-auto text-green-600" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                      </svg>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </nav>
  );
}
