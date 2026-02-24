'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Upload,
  ArrowLeft,
  FileText,
  CheckCircle2,
  AlertCircle,
  X,
  File,
} from 'lucide-react';

interface Agency {
  id: number;
  code: string;
  name: string;
  state_code: string;
}

const DOCUMENT_TYPES = [
  { value: 'specification', label: 'Technical Specification' },
  { value: 'implementation_guide', label: 'Implementation Guide' },
  { value: 'code_table', label: 'Code Table Document' },
  { value: 'addendum', label: 'Addendum/Update' },
  { value: 'mapping', label: 'Data Mapping Document' },
  { value: 'other', label: 'Other' },
];

export default function DocumentUploadPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center">Loading...</div>}>
      <DocumentUploadContent />
    </Suspense>
  );
}

function DocumentUploadContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedAgency = searchParams.get('agency');

  const [agencies, setAgencies] = useState<Agency[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [formData, setFormData] = useState({
    agency_id: preselectedAgency || '',
    document_type: '',
    title: '',
    version: '',
    effective_date: '',
    notes: '',
  });

  useEffect(() => {
    fetchAgencies();
  }, []);

  async function fetchAgencies() {
    try {
      const response = await fetch('/api/spec-manager/agencies?active=true');
      if (response.ok) {
        const data = await response.json();
        setAgencies(data.data || []);
      }
    } catch (error) {
      console.error('Failed to fetch agencies:', error);
    } finally {
      setLoading(false);
    }
  }

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelect(e.dataTransfer.files[0]);
    }
  }, []);

  const handleFileSelect = (file: File) => {
    const allowedTypes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain',
      'application/rtf',
    ];

    if (!allowedTypes.includes(file.type)) {
      setError('Invalid file type. Please upload PDF, Word, TXT, or RTF files.');
      return;
    }

    if (file.size > 50 * 1024 * 1024) {
      setError('File too large. Maximum size is 50MB.');
      return;
    }

    setSelectedFile(file);
    setError(null);

    // Auto-fill title from filename if empty
    if (!formData.title) {
      const nameWithoutExt = file.name.replace(/\.[^/.]+$/, '');
      setFormData(prev => ({ ...prev, title: nameWithoutExt }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!selectedFile) {
      setError('Please select a file to upload');
      return;
    }

    if (!formData.agency_id || !formData.document_type || !formData.title) {
      setError('Please fill in all required fields');
      return;
    }

    setUploading(true);

    try {
      const uploadData = new FormData();
      uploadData.append('file', selectedFile);
      uploadData.append('agency_id', formData.agency_id);
      uploadData.append('document_type', formData.document_type);
      uploadData.append('title', formData.title);
      if (formData.version) uploadData.append('version', formData.version);
      if (formData.effective_date) uploadData.append('effective_date', formData.effective_date);
      if (formData.notes) uploadData.append('notes', formData.notes);

      const response = await fetch('/api/spec-manager/documents/upload', {
        method: 'POST',
        body: uploadData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Upload failed');
      }

      setSuccess(true);
      setTimeout(() => {
        router.push(`/spec-manager/agencies/${formData.agency_id}`);
      }, 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  if (success) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="bg-white rounded-xl shadow-lg p-12 text-center">
          <CheckCircle2 className="w-16 h-16 mx-auto text-green-500 mb-4" />
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Upload Successful!</h2>
          <p className="text-gray-800">Document has been uploaded and is ready for processing.</p>
          <p className="text-gray-600 mt-2">Redirecting to agency details...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-lg p-6 mb-6">
        <div className="flex items-center gap-4">
          <Link href="/spec-manager/documents" className="p-2 hover:bg-gray-100 rounded-lg">
            <ArrowLeft className="w-6 h-6 text-gray-600" />
          </Link>
          <Upload className="w-10 h-10 text-purple-600" />
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Upload Document</h1>
            <p className="text-gray-800">Upload a specification document for processing</p>
          </div>
        </div>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit} className="bg-white rounded-xl shadow-lg p-6">
        {error && (
          <div className="mb-6 p-4 bg-red-50 border-2 border-red-200 rounded-lg flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
            <span className="text-red-800 font-medium">{error}</span>
          </div>
        )}

        {/* File Drop Zone */}
        <div className="mb-6">
          <label className="block text-sm font-bold text-gray-900 mb-2">
            Document File <span className="text-red-500">*</span>
          </label>
          <div
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            className={`relative border-2 border-dashed rounded-xl p-8 text-center transition-colors ${
              dragActive
                ? 'border-purple-500 bg-purple-50'
                : selectedFile
                ? 'border-green-400 bg-green-50'
                : 'border-gray-300 hover:border-purple-400'
            }`}
          >
            {selectedFile ? (
              <div className="flex items-center justify-center gap-3">
                <File className="w-10 h-10 text-green-600" />
                <div className="text-left">
                  <div className="font-bold text-gray-900">{selectedFile.name}</div>
                  <div className="text-sm text-gray-600">
                    {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedFile(null)}
                  className="ml-4 p-2 hover:bg-gray-100 rounded-full"
                >
                  <X className="w-5 h-5 text-gray-700" />
                </button>
              </div>
            ) : (
              <>
                <FileText className="w-12 h-12 mx-auto text-gray-600 mb-3" />
                <p className="text-gray-900 font-medium mb-1">
                  Drag and drop your file here, or{' '}
                  <label className="text-purple-600 hover:underline cursor-pointer">
                    browse
                    <input
                      type="file"
                      className="hidden"
                      accept=".pdf,.doc,.docx,.txt,.rtf"
                      onChange={(e) => e.target.files?.[0] && handleFileSelect(e.target.files[0])}
                    />
                  </label>
                </p>
                <p className="text-sm text-gray-600">
                  Supports PDF, Word, TXT, RTF (Max 50MB)
                </p>
              </>
            )}
          </div>
        </div>

        {/* Agency Selection */}
        <div className="mb-4">
          <label className="block text-sm font-bold text-gray-900 mb-1">
            Agency <span className="text-red-500">*</span>
          </label>
          <select
            value={formData.agency_id}
            onChange={(e) => setFormData({ ...formData, agency_id: e.target.value })}
            className="w-full px-3 py-2 border-2 border-gray-300 rounded-lg focus:border-purple-500 focus:outline-none"
            required
            disabled={loading}
          >
            <option value="">Select agency...</option>
            {agencies.map(agency => (
              <option key={agency.id} value={agency.id}>
                {agency.state_code} - {agency.name}
              </option>
            ))}
          </select>
        </div>

        {/* Document Type */}
        <div className="mb-4">
          <label className="block text-sm font-bold text-gray-900 mb-1">
            Document Type <span className="text-red-500">*</span>
          </label>
          <select
            value={formData.document_type}
            onChange={(e) => setFormData({ ...formData, document_type: e.target.value })}
            className="w-full px-3 py-2 border-2 border-gray-300 rounded-lg focus:border-purple-500 focus:outline-none"
            required
          >
            <option value="">Select type...</option>
            {DOCUMENT_TYPES.map(type => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
        </div>

        {/* Title */}
        <div className="mb-4">
          <label className="block text-sm font-bold text-gray-900 mb-1">
            Document Title <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={formData.title}
            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
            placeholder="e.g., Virginia DBHDS ADT Specification v2.8"
            className="w-full px-3 py-2 border-2 border-gray-300 rounded-lg focus:border-purple-500 focus:outline-none"
            required
          />
        </div>

        {/* Version and Effective Date */}
        <div className="grid grid-cols-2 gap-4 mb-4">
          <div>
            <label className="block text-sm font-bold text-gray-900 mb-1">
              Version
            </label>
            <input
              type="text"
              value={formData.version}
              onChange={(e) => setFormData({ ...formData, version: e.target.value })}
              placeholder="e.g., 2.8.1"
              className="w-full px-3 py-2 border-2 border-gray-300 rounded-lg focus:border-purple-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-bold text-gray-900 mb-1">
              Effective Date
            </label>
            <input
              type="date"
              value={formData.effective_date}
              onChange={(e) => setFormData({ ...formData, effective_date: e.target.value })}
              className="w-full px-3 py-2 border-2 border-gray-300 rounded-lg focus:border-purple-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Notes */}
        <div className="mb-6">
          <label className="block text-sm font-bold text-gray-900 mb-1">
            Notes
          </label>
          <textarea
            value={formData.notes}
            onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
            placeholder="Any additional notes about this document..."
            rows={3}
            className="w-full px-3 py-2 border-2 border-gray-300 rounded-lg focus:border-purple-500 focus:outline-none resize-none"
          />
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t-2 border-gray-200">
          <Link
            href="/spec-manager/documents"
            className="px-6 py-2 bg-gray-100 text-gray-900 font-bold rounded-lg hover:bg-gray-200"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={uploading || !selectedFile}
            className="flex items-center gap-2 px-6 py-2 bg-purple-600 text-white font-bold rounded-lg hover:bg-purple-700 disabled:opacity-50"
          >
            <Upload className="w-4 h-4" />
            {uploading ? 'Uploading...' : 'Upload Document'}
          </button>
        </div>
      </form>
    </div>
  );
}
