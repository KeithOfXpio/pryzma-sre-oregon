'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Users,
  ArrowLeft,
  Plus,
  Mail,
  Phone,
  Building2,
  Search,
  Edit,
  Trash2,
  UserCheck,
  Bell,
} from 'lucide-react';

interface Stakeholder {
  id: number;
  name: string;
  role: string;
  email: string;
  phone: string;
  agency: string;
  notifications: boolean;
}

// Demo stakeholders
const DEMO_STAKEHOLDERS: Stakeholder[] = [
  {
    id: 1,
    name: 'Sarah Johnson',
    role: 'Program Manager',
    email: 'sjohnson@dbhds.virginia.gov',
    phone: '(804) 555-0101',
    agency: 'Virginia DBHDS',
    notifications: true,
  },
  {
    id: 2,
    name: 'Michael Chen',
    role: 'IT Director',
    email: 'mchen@fairfaxcsb.gov',
    phone: '(703) 555-0202',
    agency: 'Fairfax-Falls Church CSB',
    notifications: true,
  },
  {
    id: 3,
    name: 'Lisa Rodriguez',
    role: 'Data Analyst',
    email: 'lrodriguez@dbhds.virginia.gov',
    phone: '(804) 555-0303',
    agency: 'Virginia DBHDS',
    notifications: false,
  },
  {
    id: 4,
    name: 'James Williams',
    role: 'Clinical Director',
    email: 'jwilliams@fairfaxcsb.gov',
    phone: '(703) 555-0404',
    agency: 'Fairfax-Falls Church CSB',
    notifications: true,
  },
];

export default function StakeholdersPage() {
  const [stakeholders] = useState<Stakeholder[]>(DEMO_STAKEHOLDERS);
  const [searchQuery, setSearchQuery] = useState('');

  const filteredStakeholders = stakeholders.filter(
    (s) =>
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.agency.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <Link
            href="/spec-manager"
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-5 h-5 text-gray-600" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <Users className="w-6 h-6 text-green-600" />
              Stakeholder Management
            </h1>
            <p className="text-gray-500">
              Manage contacts for spec change notifications
            </p>
          </div>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700">
          <Plus className="w-4 h-4" />
          Add Stakeholder
        </button>
      </div>

      {/* Search */}
      <div className="mb-6">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
            placeholder="Search stakeholders by name, email, or agency..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-3 border-2 border-gray-200 rounded-lg focus:border-green-500 focus:ring-2 focus:ring-green-200"
          />
        </div>
      </div>

      {/* Stakeholder Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredStakeholders.map((stakeholder) => (
          <div
            key={stakeholder.id}
            className="bg-white rounded-xl shadow-lg border-2 border-gray-200 p-6 hover:border-green-300 transition-colors"
          >
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center">
                  <UserCheck className="w-6 h-6 text-green-600" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900">{stakeholder.name}</h3>
                  <p className="text-sm text-gray-500">{stakeholder.role}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button className="p-2 hover:bg-gray-100 rounded-lg">
                  <Edit className="w-4 h-4 text-gray-500" />
                </button>
                <button className="p-2 hover:bg-red-100 rounded-lg">
                  <Trash2 className="w-4 h-4 text-red-500" />
                </button>
              </div>
            </div>

            <div className="space-y-2 text-sm">
              <div className="flex items-center gap-2 text-gray-600">
                <Building2 className="w-4 h-4 text-gray-400" />
                {stakeholder.agency}
              </div>
              <div className="flex items-center gap-2 text-gray-600">
                <Mail className="w-4 h-4 text-gray-400" />
                <a href={`mailto:${stakeholder.email}`} className="text-blue-600 hover:underline">
                  {stakeholder.email}
                </a>
              </div>
              <div className="flex items-center gap-2 text-gray-600">
                <Phone className="w-4 h-4 text-gray-400" />
                {stakeholder.phone}
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-gray-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className={`w-4 h-4 ${stakeholder.notifications ? 'text-green-500' : 'text-gray-400'}`} />
                <span className={`text-sm ${stakeholder.notifications ? 'text-green-600' : 'text-gray-500'}`}>
                  {stakeholder.notifications ? 'Notifications ON' : 'Notifications OFF'}
                </span>
              </div>
              <button
                className={`px-3 py-1 rounded-full text-xs font-medium ${
                  stakeholder.notifications
                    ? 'bg-green-100 text-green-700'
                    : 'bg-gray-100 text-gray-600'
                }`}
              >
                {stakeholder.notifications ? 'Disable' : 'Enable'}
              </button>
            </div>
          </div>
        ))}
      </div>

      {filteredStakeholders.length === 0 && (
        <div className="text-center py-12 bg-gray-50 rounded-xl">
          <Users className="w-12 h-12 mx-auto text-gray-400 mb-4" />
          <h3 className="text-lg font-medium text-gray-900">No stakeholders found</h3>
          <p className="text-gray-500">Try adjusting your search criteria</p>
        </div>
      )}

      {/* Info Box */}
      <div className="mt-8 bg-green-50 border-2 border-green-200 rounded-xl p-6">
        <h3 className="font-bold text-green-800 mb-2">About Stakeholder Notifications</h3>
        <p className="text-green-700 text-sm">
          Stakeholders with notifications enabled will receive email alerts when specification
          documents are updated, new versions are published, or critical changes are detected
          by the URL monitors. Configure notification preferences for each stakeholder individually.
        </p>
      </div>
    </div>
  );
}
