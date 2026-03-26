'use client';

import Link from 'next/link';
import { useState } from 'react';
import RejectionBadge from './RejectionBadge';
import { useRole } from '@/lib/role-context';
import {
  PlayCircleIcon,
  BookOpenIcon,
  ExclamationTriangleIcon,
  ComputerDesktopIcon,
  ChevronDownIcon,
  CheckIcon,
  Cog6ToothIcon,
  UserIcon,
} from '@heroicons/react/24/outline';
import { CheckIcon as CheckIconSolid } from '@heroicons/react/20/solid';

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
              <PlayCircleIcon className="w-4 h-4" />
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
              <BookOpenIcon className="w-4 h-4" />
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
                <ExclamationTriangleIcon className="w-4 h-4" />
              )}
              {!isAdmin ? 'Your Rejections' : 'Rejections'}
              <RejectionBadge />
            </Link>

            {/* AI Monitor/Help */}
            <Link
              href="/ai-monitor"
              className="px-3 py-1.5 rounded text-sm font-medium bg-purple-600 hover:bg-purple-700 transition-colors flex items-center gap-1"
            >
              <ComputerDesktopIcon className="w-4 h-4" />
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
                <ChevronDownIcon className="w-3 h-3" />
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
                  <ChevronDownIcon className="w-3 h-3 flex-shrink-0" />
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
                        <CheckIconSolid className="w-4 h-4 ml-auto text-blue-600 flex-shrink-0" />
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
                    <Cog6ToothIcon className="w-4 h-4" />
                    Admin
                  </>
                ) : (
                  <>
                    <UserIcon className="w-4 h-4" />
                    User
                  </>
                )}
                <ChevronDownIcon className="w-3 h-3" />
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
                    <Cog6ToothIcon className="w-4 h-4" />
                    <div>
                      <div className="font-medium">Platform Admin</div>
                      <div className="text-xs text-gray-500">Xpio / NextGen view</div>
                    </div>
                    {isAdmin && (
                      <CheckIconSolid className="w-4 h-4 ml-auto text-blue-600" />
                    )}
                  </button>
                  <button
                    onClick={() => { setViewMode('user'); setRoleMenuOpen(false); }}
                    className={`w-full text-left px-4 py-2 text-sm hover:bg-gray-100 flex items-center gap-2 ${
                      !isAdmin ? 'bg-green-50 text-green-700 font-medium' : 'text-gray-700'
                    }`}
                  >
                    <UserIcon className="w-4 h-4" />
                    <div>
                      <div className="font-medium">End User</div>
                      <div className="text-xs text-gray-500">Fairfax CSB Staff view</div>
                    </div>
                    {!isAdmin && (
                      <CheckIconSolid className="w-4 h-4 ml-auto text-green-600" />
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
