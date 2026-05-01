'use client';

/* NavBar — application-wide navigation with dropdown menus.
 *
 * ICONS: All icons come from @heroicons/react (24/outline for nav,
 * 20/solid for check marks).  Earlier versions used inline <svg> which
 * caused inconsistent sizing and made the bundle harder to audit.
 * To add a new icon, import it from the appropriate heroicons set.
 *
 * ADDING A NEW DROPDOWN ITEM: Wrap <NavDropdownItem> (or plain <Link>)
 * inside a <NavDropdown>.  The shared component handles open/close state
 * and the transparent overlay — no extra wiring needed. */

import Link from 'next/link';
import { useState, useRef, useEffect } from 'react';
import { useRole } from '@/lib/role-context';
import { useSubmissionType } from '@/lib/submission-type-context';
import {
  BookOpenIcon,
  ComputerDesktopIcon,
  ChevronDownIcon,
  Cog6ToothIcon,
  UserIcon,
} from '@heroicons/react/24/outline';
import { CheckIcon as CheckIconSolid } from '@heroicons/react/20/solid';

/* ── Shared dropdown wrapper ──────────────────────────────────────────
 * Renders a button + absolutely-positioned menu panel.
 *
 * WHY THE OVERLAY EXISTS:
 * In a flex row, each nav item is a `position:relative` div so its
 * dropdown can be `position:absolute`.  But sibling relative divs each
 * create their own stacking context — a later sibling's stacking context
 * sits on top of an earlier sibling's dropdown, swallowing pointer
 * events even when the dropdown has a high z-index.  A simple z-index
 * on the parent cannot escape this because stacking contexts are
 * resolved per-sibling.
 *
 * The fix: when a dropdown opens, a full-viewport transparent overlay
 * (z-[90]) is rendered as a *sibling of the entire nav row* (via
 * React fragment).  The menu panel itself sits at z-[100], above the
 * overlay and above every other nav stacking context.  Clicking
 * anywhere on the overlay calls onClose, giving us "click outside to
 * dismiss" for free.
 *
 * To add a new dropdown: <NavDropdown label="X" ...><Link>...</Link></NavDropdown>
 * ─────────────────────────────────────────────────────────────────── */
function NavDropdown({
  label,
  icon,
  buttonClassName,
  menuClassName = 'w-48',
  open,
  onToggle,
  onClose,
  children,
}: {
  label: React.ReactNode;
  icon?: React.ReactNode;
  buttonClassName: string;
  menuClassName?: string;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <>
      {/* Transparent overlay – closes the menu on outside click */}
      {open && (
        <div
          className="fixed inset-0 z-[90]"
          onClick={onClose}
        />
      )}
      <div className="relative">
        <button onClick={onToggle} className={buttonClassName}>
          {icon}
          {label}
          <ChevronDownIcon className="w-3 h-3" />
        </button>
        {open && (
          <div className={`absolute right-0 mt-1 ${menuClassName} bg-white rounded-md shadow-lg z-[100] py-1`}>
            {children}
          </div>
        )}
      </div>
    </>
  );
}

/* Menu item styles */
const menuItem = 'block w-full text-left px-4 py-2 text-sm transition-colors cursor-pointer';
const menuDefault = `${menuItem} text-gray-700 hover:bg-blue-50 hover:text-blue-800`;
const menuAccent = (color: string) => `${menuItem} text-${color}-700 hover:bg-${color}-50 hover:text-${color}-900 font-medium`;

export default function NavBar() {
  const [operationsOpen, setOperationsOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const [customerOpen, setCustomerOpen] = useState(false);
  const [submissionTypeOpen, setSubmissionTypeOpen] = useState(false);

  const { viewMode, setViewMode, currentAgency, isAdmin, currentCustomer, availableCustomers, setCurrentCustomer, brandColor } = useRole();
  const { currentType, availableTypes, typeCode, isVIDES } = useSubmissionType();

  const closeAllMenus = () => {
    setOperationsOpen(false);
    setAdminOpen(false);
    setRoleMenuOpen(false);
    setCustomerOpen(false);
    setSubmissionTypeOpen(false);
  };

  const toggleMenu = (setter: React.Dispatch<React.SetStateAction<boolean>>, current: boolean) => {
    closeAllMenus();
    setter(!current);
  };

  return (
    <nav className="bg-gradient-to-r from-nav to-nav-end text-white shadow-lg">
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
          <div className="flex items-center gap-1.5">
            {/* ── Submission Type Selector ──────────────────────────────────
                Mode switching is navigation, not state mutation (ADR-001 §3.4).
                Each type links to its pipeline home page. Active state is
                derived from the URL via SubmissionTypeContext.
                ──────────────────────────────────────────────────────────── */}
            {availableTypes.length > 1 ? (
              <NavDropdown
                label={isVIDES ? 'VIDES' : typeCode === 'isp' ? 'ISP' : (currentType?.display_name || 'ADT HL7')}
                buttonClassName={`min-w-[6.5rem] px-3 py-1.5 rounded text-sm font-medium text-center transition-colors flex items-center justify-center gap-1 ${
                  isVIDES
                    ? 'bg-teal-600 hover:bg-teal-500'
                    : typeCode === 'isp'
                      ? 'bg-indigo-600 hover:bg-indigo-500'
                      : 'bg-accent hover:bg-accent-hover'
                }`}
                menuClassName="w-56"
                open={submissionTypeOpen}
                onToggle={() => toggleMenu(setSubmissionTypeOpen, submissionTypeOpen)}
                onClose={closeAllMenus}
              >
                <div className="px-4 py-2 text-xs font-medium text-gray-500 bg-gray-50 rounded-t-md">
                  SUBMISSION TYPE
                </div>
                {availableTypes.map((t) => (
                  <Link
                    key={t.id}
                    href={
                      t.submission_type === 'vides' ? '/pipeline/vides' :
                      t.submission_type === 'isp'   ? '/pipeline/isp'   :
                                                      '/pipeline/adt'
                    }
                    onClick={closeAllMenus}
                    className={`w-full text-left px-4 py-2 text-sm hover:bg-blue-50 hover:text-blue-800 transition-colors flex items-center gap-2 ${
                      typeCode === t.submission_type ? 'bg-blue-50 text-blue-700 font-medium' : 'text-gray-700'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full flex-shrink-0 ${
                      t.submission_type === 'vides' ? 'bg-teal-500' :
                      t.submission_type === 'isp'   ? 'bg-indigo-500' : 'bg-blue-500'
                    }`} />
                    <div className="min-w-0">
                      <div className="truncate">{t.display_name}</div>
                      <div className="text-xs text-gray-400">
                        {t.transport_type === 'sftp' ? 'SFTP' : t.transport_type === 'direct_api' ? 'Direct API' : t.transport_type}
                      </div>
                    </div>
                    {typeCode === t.submission_type && (
                      <CheckIconSolid className="w-4 h-4 ml-auto text-blue-600 flex-shrink-0" />
                    )}
                  </Link>
                ))}
              </NavDropdown>
            ) : (
              <span className="min-w-[6.5rem] px-3 py-1.5 rounded text-sm font-medium text-center bg-accent flex items-center justify-center gap-1">
                {currentType?.display_name || 'ADT HL7'}
              </span>
            )}

            <Link
              href="/"
              className="min-w-[6.5rem] px-3 py-1.5 rounded text-sm font-medium text-center bg-white/10 hover:bg-white/20 transition-colors"
            >
              Dashboard
            </Link>
            <Link
              href="/training"
              className="min-w-[6.5rem] px-3 py-1.5 rounded text-sm font-medium text-center bg-training hover:bg-training-hover transition-colors flex items-center justify-center gap-1"
            >
              <BookOpenIcon className="w-4 h-4" />
              Training
            </Link>

            {/* AI Monitor/Help */}
            <Link
              href="/ai-monitor"
              className="min-w-[6.5rem] px-3 py-1.5 rounded text-sm font-medium text-center bg-accent hover:bg-accent-hover transition-colors flex items-center justify-center gap-1"
            >
              <ComputerDesktopIcon className="w-4 h-4" />
              {!isAdmin ? 'AI Help' : 'AI Monitor'}
            </Link>

            {/* ── Operations Dropdown ──
                Links resolve to the type-specific page so the active submission
                type (ADT/VIDES) is preserved when navigating between ops pages. */}
            <NavDropdown
              label="Operations"
              buttonClassName="min-w-[6.5rem] px-3 py-1.5 rounded text-sm font-medium text-center bg-primary hover:bg-primary-hover transition-colors flex items-center justify-center gap-1"
              menuClassName="w-44"
              open={operationsOpen}
              onToggle={() => toggleMenu(setOperationsOpen, operationsOpen)}
              onClose={closeAllMenus}
            >
              <Link href={isVIDES ? '/pipeline/vides' : '/pipeline/adt'} className={menuDefault} onClick={closeAllMenus}>
                Pipeline
              </Link>
              <Link href={isVIDES ? '/preflight/vides' : '/preflight/adt'} className={menuAccent('orange')} onClick={closeAllMenus}>
                Pre-flight
              </Link>
              <Link href={isVIDES ? '/pending/vides' : '/pending/adt'} className={menuAccent('amber')} onClick={closeAllMenus}>
                {isVIDES ? 'Pending Assessments' : 'Pending Messages'}
              </Link>
              <Link href={isVIDES ? '/batches/vides' : '/batches/adt'} className={menuDefault} onClick={closeAllMenus}>
                Batches
              </Link>
              <Link href="/scheduler" className={menuDefault} onClick={closeAllMenus}>
                Scheduler
              </Link>
              {!isAdmin && (
                <>
                  <div className="border-t border-gray-100 my-1"></div>
                  <Link href="/architecture" className={menuAccent('blue')} onClick={closeAllMenus}>
                    System Training
                  </Link>
                </>
              )}
            </NavDropdown>

            {/* ── Admin Dropdown ── */}
            {isAdmin && (
              <NavDropdown
                label="Admin"
                buttonClassName="min-w-[6.5rem] px-3 py-1.5 rounded text-sm font-medium text-center bg-admin hover:bg-admin-hover transition-colors flex items-center justify-center gap-1"
                menuClassName="w-48"
                open={adminOpen}
                onToggle={() => toggleMenu(setAdminOpen, adminOpen)}
                onClose={closeAllMenus}
              >
                <Link href="/architecture" className={menuDefault} onClick={closeAllMenus}>
                  System Architecture
                </Link>
                <Link href="/database" className={menuDefault} onClick={closeAllMenus}>
                  Database Schema
                </Link>
                <Link href="/api-docs" className={menuDefault} onClick={closeAllMenus}>
                  API Reference
                </Link>
                <Link href="/ai-admin" className={menuAccent('purple')} onClick={closeAllMenus}>
                  AI Administration
                </Link>
                <div className="border-t border-gray-100 my-1"></div>
                <Link href="/nextgen-sim" className={menuAccent('orange')} onClick={closeAllMenus}>
                  NextGen EHR (Sim)
                </Link>
                <Link href="/spec-manager" className={menuDefault} onClick={closeAllMenus}>
                  Spec Manager
                </Link>
                <Link href="/field-lineage" className={menuAccent('indigo')} onClick={closeAllMenus}>
                  Field Lineage
                </Link>
                <Link href="/help" className={menuDefault} onClick={closeAllMenus}>
                  Help / Docs
                </Link>
                <div className="border-t border-gray-100 my-1"></div>
                <Link href="/mirth" className={menuDefault} onClick={closeAllMenus}>
                  Mirth Connect
                </Link>
              </NavDropdown>
            )}

            {/* ── Customer Switcher ── */}
            <NavDropdown
              label={
                <>
                  <span
                    className="w-3 h-3 rounded-full border-2 border-white/50 flex-shrink-0"
                    style={{ backgroundColor: brandColor }}
                  />
                  <span className="hidden sm:inline max-w-[140px] truncate">
                    {currentCustomer?.short_name || currentCustomer?.name || currentAgency.code}
                  </span>
                  <span className="sm:hidden">{currentAgency.code}</span>
                </>
              }
              buttonClassName="min-w-[6.5rem] px-3 py-1.5 rounded text-sm font-medium bg-admin hover:bg-admin-hover transition-colors flex items-center justify-center gap-1.5"
              menuClassName="w-64"
              open={customerOpen && isAdmin && availableCustomers.length > 1}
              onToggle={() => toggleMenu(setCustomerOpen, customerOpen)}
              onClose={closeAllMenus}
            >
              <div className="px-4 py-2 text-xs font-medium text-gray-500 bg-gray-50 rounded-t-md">
                SWITCH CUSTOMER
              </div>
              {availableCustomers.map((c) => (
                <button
                  key={c.id}
                  onClick={() => { setCurrentCustomer(c); closeAllMenus(); }}
                  className={`w-full text-left px-4 py-2 text-sm hover:bg-blue-50 hover:text-blue-800 transition-colors flex items-center gap-2 ${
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
            </NavDropdown>

            {/* ── Role Toggle (gear button) ── */}
            <NavDropdown
              label={null}
              icon={isAdmin ? <Cog6ToothIcon className="w-4 h-4" /> : <UserIcon className="w-4 h-4" />}
              buttonClassName={`px-2.5 h-8 rounded transition-colors flex items-center gap-0.5 ${
                isAdmin ? 'bg-gray-700 hover:bg-gray-600' : 'bg-green-600 hover:bg-green-500'
              }`}
              menuClassName="w-56"
              open={roleMenuOpen}
              onToggle={() => toggleMenu(setRoleMenuOpen, roleMenuOpen)}
              onClose={closeAllMenus}
            >
              <div className="px-4 py-2 text-xs font-medium text-gray-500 bg-gray-50 rounded-t-md">
                DEMO VIEW MODE
              </div>
              <button
                onClick={() => { setViewMode('admin'); closeAllMenus(); }}
                className={`w-full text-left px-4 py-2 text-sm hover:bg-blue-50 hover:text-blue-800 transition-colors flex items-center gap-2 ${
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
                onClick={() => { setViewMode('user'); closeAllMenus(); }}
                className={`w-full text-left px-4 py-2 text-sm hover:bg-blue-50 hover:text-blue-800 transition-colors flex items-center gap-2 ${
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
            </NavDropdown>
          </div>
        </div>
      </div>
    </nav>
  );
}
