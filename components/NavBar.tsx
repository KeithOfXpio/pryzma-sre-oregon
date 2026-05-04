'use client';

import Link from "next/link";
import { useState, useEffect, useRef } from "react";
import {
  LayoutDashboard,
  GitBranch,
  Users,
  AlertTriangle,
  AlertOctagon,
  ShieldCheck,
  HelpCircle,
  ChevronDown,
  Menu,
  X,
  Stethoscope,
  Settings,
} from "lucide-react";

export default function NavBar() {
  const [opsOpen, setOpsOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const opsRef = useRef<HTMLDivElement>(null);
  const adminRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (opsRef.current && !opsRef.current.contains(e.target as Node)) setOpsOpen(false);
      if (adminRef.current && !adminRef.current.contains(e.target as Node)) setAdminOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  return (
    <nav className="bg-gradient-to-r from-green-900 to-green-700 text-white shadow-lg">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14">
          {/* Logo */}
          <Link href="/" className="flex items-center space-x-2">
            <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center">
              <span className="text-green-900 font-bold text-lg">P</span>
            </div>
            <span className="font-bold text-base hidden sm:block">Pryzma SRE</span>
            <span className="text-xs bg-green-600 px-2 py-0.5 rounded-full font-medium hidden sm:block">
              Oregon ROADS
            </span>
          </Link>

          {/* Desktop Nav */}
          <div className="hidden md:flex items-center space-x-1">
            <Link href="/" className="px-3 py-1.5 rounded text-sm font-medium hover:bg-green-800 transition-colors flex items-center gap-1.5">
              <LayoutDashboard className="w-4 h-4" />
              Dashboard
            </Link>

            {/* Operations Dropdown */}
            <div className="relative" ref={opsRef}>
              <button
                onClick={() => { setOpsOpen(!opsOpen); setAdminOpen(false); }}
                className="px-3 py-1.5 rounded text-sm font-medium bg-green-600 hover:bg-green-500 transition-colors flex items-center gap-1"
              >
                <GitBranch className="w-4 h-4" />
                Operations
                <ChevronDown className="w-3 h-3" />
              </button>
              {opsOpen && (
                <div className="absolute left-0 mt-1 w-48 bg-white rounded-md shadow-lg z-50 py-1">
                  <Link href="/pipeline" onClick={() => setOpsOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">
                    <GitBranch className="w-4 h-4 text-green-600" />
                    Pipeline
                  </Link>
                  <Link href="/clients" onClick={() => setOpsOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">
                    <Users className="w-4 h-4 text-green-600" />
                    Clients
                  </Link>
                  <Link href="/intake-errors" onClick={() => setOpsOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm text-orange-700 hover:bg-orange-50 font-medium">
                    <AlertOctagon className="w-4 h-4" />
                    Intake Errors
                  </Link>
                  <Link href="/rejections" onClick={() => setOpsOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm text-red-700 hover:bg-red-50 font-medium">
                    <AlertTriangle className="w-4 h-4" />
                    OHA Rejections
                  </Link>
                  <div className="border-t border-gray-100 my-1" />
                  <Link href="/advancedmd-sim" onClick={() => setOpsOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm text-orange-700 hover:bg-orange-50 font-medium">
                    <Stethoscope className="w-4 h-4" />
                    AdvancedMD Simulator
                  </Link>
                  <Link href="/roads-sim" onClick={() => setOpsOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm text-green-700 hover:bg-green-50 font-medium">
                    <ShieldCheck className="w-4 h-4" />
                    ROADS Simulator
                  </Link>
                </div>
              )}
            </div>

            {/* Admin Dropdown */}
            <div className="relative" ref={adminRef}>
              <button
                onClick={() => { setAdminOpen(!adminOpen); setOpsOpen(false); }}
                className="px-3 py-1.5 rounded text-sm font-medium bg-green-800 hover:bg-green-600 transition-colors flex items-center gap-1"
              >
                Admin
                <ChevronDown className="w-3 h-3" />
              </button>
              {adminOpen && (
                <div className="absolute right-0 mt-1 w-48 bg-white rounded-md shadow-lg z-50 py-1">
                  <Link href="/certification" onClick={() => setAdminOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">
                    <ShieldCheck className="w-4 h-4 text-green-600" />
                    Certification
                  </Link>
                  <Link href="/admin/workflow" onClick={() => setAdminOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">
                    <GitBranch className="w-4 h-4 text-green-600" />
                    Workflow &amp; Rules
                  </Link>
                  <Link href="/admin/setup-guide" onClick={() => setAdminOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">
                    <Settings className="w-4 h-4 text-green-600" />
                    AMD Setup Guide
                  </Link>
                  <Link href="/help" onClick={() => setAdminOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">
                    <HelpCircle className="w-4 h-4 text-green-600" />
                    Help / Docs
                  </Link>
                </div>
              )}
            </div>
          </div>

          {/* Right side: OHA badge */}
          <div className="hidden md:flex items-center">
            <div className="bg-green-800 border border-green-600 px-3 py-1 rounded-full text-xs font-medium">
              OHA ROADS EDI v2
            </div>
          </div>

          {/* Mobile menu button */}
          <button className="md:hidden p-1.5 rounded hover:bg-green-800" onClick={() => setMobileOpen(!mobileOpen)}>
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Nav */}
      {mobileOpen && (
        <div className="md:hidden border-t border-green-600 px-4 pb-3 space-y-1">
          <Link href="/" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded text-sm hover:bg-green-800 flex items-center gap-2">
            <LayoutDashboard className="w-4 h-4" /> Dashboard
          </Link>
          <Link href="/pipeline" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded text-sm hover:bg-green-800 flex items-center gap-2">
            <GitBranch className="w-4 h-4" /> Pipeline
          </Link>
          <Link href="/clients" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded text-sm hover:bg-green-800 flex items-center gap-2">
            <Users className="w-4 h-4" /> Clients
          </Link>
          <Link href="/intake-errors" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded text-sm hover:bg-green-800 flex items-center gap-2">
            <AlertOctagon className="w-4 h-4" /> Intake Errors
          </Link>
          <Link href="/rejections" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded text-sm hover:bg-green-800 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" /> OHA Rejections
          </Link>
          <Link href="/advancedmd-sim" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded text-sm hover:bg-green-800 flex items-center gap-2">
            <Stethoscope className="w-4 h-4" /> AdvancedMD Simulator
          </Link>
          <Link href="/roads-sim" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded text-sm hover:bg-green-800 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" /> ROADS Simulator
          </Link>
          <Link href="/certification" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded text-sm hover:bg-green-800 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" /> Certification
          </Link>
          <Link href="/admin/workflow" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded text-sm hover:bg-green-800 flex items-center gap-2">
            <GitBranch className="w-4 h-4" /> Workflow &amp; Rules
          </Link>
          <Link href="/admin/setup-guide" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded text-sm hover:bg-green-800 flex items-center gap-2">
            <Settings className="w-4 h-4" /> AMD Setup Guide
          </Link>
          <Link href="/help" onClick={() => setMobileOpen(false)} className="block px-3 py-2 rounded text-sm hover:bg-green-800 flex items-center gap-2">
            <HelpCircle className="w-4 h-4" /> Help / Docs
          </Link>
        </div>
      )}
    </nav>
  );
}
