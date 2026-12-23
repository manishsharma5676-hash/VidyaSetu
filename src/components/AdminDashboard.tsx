import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  escapeCsvCell,
  formatAadharDisplay,
  formatBytes,
  formatCurrencyINR,
  formatDateDisplay,
  getTodayISO,
  maskAadhar,
  PAYMENT_MODES,
} from '../constants';
import type { AdminAuthStatus, AdminStats, FeeStatus, PaymentMode, StudentRecord } from '../types';
import {
  ApiError,
  deleteStudentRecord,
  fetchAdminRegistrations,
  fetchAdminStatus,
  fetchProtectedDocumentBlobUrl,
  loginAdmin,
  logoutAdmin,
  setupAdminPassword,
  updateStudentFeeStatus,
} from '../utils/api';

interface AdminDashboardProps {
  onGoToRegister: () => void;
}

const emptyStats: AdminStats = {
  totalRegistrations: 0,
  paidCount: 0,
  pendingCount: 0,
  totalFeeExpected: 0,
  totalFeeCollected: 0,
  totalFeePending: 0,
  collectionRate: 0,
  storage: { databaseBytes: 0, uploadsBytes: 0, uploadFileCount: 0, totalBytes: 0 },
};

interface DocumentViewerProps {
  token: string;
  filename: string;
  label: string;
  sizeBytes: number;
  onZoom: (url: string, label: string) => void;
}

const ProtectedDocumentCard: React.FC<DocumentViewerProps> = ({
  token,
  filename,
  label,
  sizeBytes,
  onZoom,
}) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    setLoading(true);
    setError('');

    fetchProtectedDocumentBlobUrl(token, filename)
      .then((url) => {
        createdUrl = url;
        if (active) {
          setBlobUrl(url);
        } else {
          URL.revokeObjectURL(url);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load image.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [token, filename]);

  return (
    <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50">
      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-200 bg-white">
        <span className="text-xs font-medium text-slate-800">{label}</span>
        <span className="text-xs font-mono text-slate-500 tabular-nums">{formatBytes(sizeBytes)}</span>
      </div>
      <div className="h-44 flex items-center justify-center p-2">
        {loading && <span className="text-xs text-slate-500">Loading image…</span>}
        {!loading && error && (
          <div className="text-center px-3">
            <AlertCircle className="w-5 h-5 text-red-600 mx-auto mb-1" aria-hidden="true" />
            <p className="text-xs text-red-700">{error}</p>
          </div>
        )}
        {!loading && !error && blobUrl && (
          <button
            type="button"
            onClick={() => onZoom(blobUrl, label)}
            className="relative group w-full h-full flex items-center justify-center overflow-hidden rounded"
            title={`View full ${label}`}
          >
            <img
              src={blobUrl}
              alt={label}
              referrerPolicy="no-referrer"
              className="max-h-full max-w-full object-contain rounded"
            />
            <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-1 text-xs font-medium bg-slate-900/80 text-white rounded opacity-0 group-hover:opacity-100 transition-opacity">
              <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
              Zoom
            </span>
          </button>
        )}
      </div>
    </div>
  );
};

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onGoToRegister }) => {
  // Token kept strictly in React memory (never persisted to localStorage/sessionStorage).
  const [token, setToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [records, setRecords] = useState<StudentRecord[]>([]);
  const [stats, setStats] = useState<AdminStats>(emptyStats);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | FeeStatus>('all');

  const [selectedStudent, setSelectedStudent] = useState<StudentRecord | null>(null);
  const [showFullAadhar, setShowFullAadhar] = useState(false);
  const [editFeeStatus, setEditFeeStatus] = useState<FeeStatus>('pending');
  const [editPaymentMode, setEditPaymentMode] = useState<PaymentMode>('');
  const [editPaymentDate, setEditPaymentDate] = useState<string>(getTodayISO());
  const [editPaymentNote, setEditPaymentNote] = useState<string>('');
  const [savingUpdate, setSavingUpdate] = useState(false);
  const [modalMessage, setModalMessage] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [zoomedDoc, setZoomedDoc] = useState<{ url: string; label: string } | null>(null);

  useEffect(() => {
    let active = true;
    fetchAdminStatus(null)
      .then((status) => {
        if (active) setAuthStatus(status);
      })
      .catch(() => {
        if (active) setAuthStatus({ configured: true, envManaged: false, authenticated: false });
      })
      .finally(() => {
        if (active) setCheckingAuth(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadRegistrations = useCallback(
    async (activeToken: string, q: string, status: 'all' | FeeStatus) => {
      setLoadingData(true);
      setDataError('');
      try {
        const res = await fetchAdminRegistrations(activeToken, { q, status });
        setRecords(res.registrations);
        setStats(res.stats);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          setToken(null);
          setAuthStatus((prev) => (prev ? { ...prev, authenticated: false } : null));
          setAuthError('Session expired. Please sign in again.');
          return;
        }
        setDataError(err instanceof Error ? err.message : 'Unable to load records.');
      } finally {
        setLoadingData(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!token) return;
    const handle = window.setTimeout(() => {
      void loadRegistrations(token, searchQuery, statusFilter);
    }, 180);
    return () => window.clearTimeout(handle);
  }, [token, searchQuery, statusFilter, loadRegistrations]);

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (passwordInput.length < 8) {
      setAuthError('Password must be at least 8 characters.');
      return;
    }
    if (passwordInput !== confirmPasswordInput) {
      setAuthError('Both passwords must match.');
      return;
    }
    setAuthSubmitting(true);
    try {
      const issuedToken = await setupAdminPassword(passwordInput);
      setPasswordInput('');
      setConfirmPasswordInput('');
      setAuthStatus({ configured: true, envManaged: false, authenticated: true });
      setToken(issuedToken);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to create admin password.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      const issuedToken = await loginAdmin(passwordInput);
      setPasswordInput('');
      setAuthStatus((prev) => (prev ? { ...prev, configured: true, authenticated: true } : null));
      setToken(issuedToken);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Incorrect admin password.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    const oldToken = token;
    setToken(null);
    setRecords([]);
    setStats(emptyStats);
    setSelectedStudent(null);
    setConfirmDeleteId(null);
    setZoomedDoc(null);
    setAuthStatus((prev) => (prev ? { ...prev, authenticated: false } : null));
    await logoutAdmin(oldToken);
  };

  const openStudentDetail = (record: StudentRecord) => {
    setSelectedStudent(record);
    setShowFullAadhar(false);
    setEditFeeStatus(record.feeStatus);
    setEditPaymentMode(record.paymentMode || 'UPI');
    setEditPaymentDate(record.paymentDate || getTodayISO());
    setEditPaymentNote(record.paymentNote || '');
    setModalMessage('');
    setConfirmDeleteId(null);
  };

  const handleSaveFeeStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !selectedStudent) return;
    setSavingUpdate(true);
    setModalMessage('');
    try {
      const updated = await updateStudentFeeStatus(token, selectedStudent.id, {
        feeStatus: editFeeStatus,
        paymentMode: editFeeStatus === 'paid' ? editPaymentMode : '',
        paymentDate: editFeeStatus === 'paid' ? editPaymentDate : '',
        paymentNote: editFeeStatus === 'paid' ? editPaymentNote.trim() : '',
      });
      setSelectedStudent(updated.registration);
      setStats(updated.stats);
      setRecords((prev) => {
        const mapped = prev.map((r) => (r.id === updated.registration.id ? updated.registration : r));
        if (statusFilter === 'all') return mapped;
        return mapped.filter((r) => r.feeStatus === statusFilter);
      });
      setModalMessage('Fee status updated successfully.');
    } catch (err) {
      setModalMessage(err instanceof Error ? err.message : 'Unable to save fee status.');
    } finally {
      setSavingUpdate(false);
    }
  };

  const handleDeleteRecord = async (id: string) => {
    if (!token) return;
    setDeleting(true);
    try {
      const res = await deleteStudentRecord(token, id);
      setStats(res.stats);
      setRecords((prev) => prev.filter((r) => r.id !== id));
      setSelectedStudent(null);
      setConfirmDeleteId(null);
    } catch (err) {
      setModalMessage(err instanceof Error ? err.message : 'Unable to delete record.');
    } finally {
      setDeleting(false);
    }
  };

  const handleExportCsv = () => {
    if (records.length === 0) return;
    const headers = [
      'Registration ID',
      'Registration Date',
      'Name',
      "Father's Name",
      'Mobile No',
      'Email',
      'District',
      'State',
      'Pin Code',
      'Occupation',
      'Aadhaar (Masked)',
      'School Name',
      'School Contact No',
      'School District',
      'School State',
      'School Pin Code',
      'School Fee (INR)',
      'Fee Status',
      'Payment Mode',
      'Payment Date',
      'Payment Note',
    ];
    const rows = records.map((r) =>
      [
        r.id,
        formatDateDisplay(r.registrationDate),
        r.name,
        r.fatherName,
        r.mobileNo,
        r.email,
        r.district,
        r.state,
        r.pinCode,
        r.occupation,
        maskAadhar(r.aadharNo),
        r.schoolName,
        r.schoolContactNo,
        r.schoolDistrict,
        r.schoolState,
        r.schoolPinCode,
        r.schoolFee,
        r.feeStatus === 'paid' ? 'Paid' : 'Pending',
        r.paymentMode,
        r.paymentDate ? formatDateDisplay(r.paymentDate) : '',
        r.paymentNote,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
    const csv = [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `vidyasetu-students-${getTodayISO()}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  if (checkingAuth) {
    return (
      <div className="max-w-md mx-auto py-16 text-center text-sm text-slate-600">
        Checking admin access…
      </div>
    );
  }

  // First-run setup or Sign-In gate
  if (!token) {
    const needsSetup = authStatus !== null && !authStatus.configured;
    return (
      <div className="max-w-md mx-auto pt-4 pb-10">
        <div className="bg-white border border-slate-200 rounded-xl p-7">
          <div className="flex items-center gap-2.5 mb-2">
            <Lock className="w-5 h-5 text-blue-700" aria-hidden="true" />
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
              {needsSetup ? 'Set up Admin Password' : 'Admin Sign In'}
            </h1>
          </div>
          <p className="text-sm text-slate-600 mb-6">
            {needsSetup
              ? 'First-time setup: create a strong password (min 8 characters) to lock student records, Aadhaar photos, and fee controls. This password is stored as a salted hash on the server.'
              : 'Sign in with your admin password to view student forms, verify uploaded documents, and update fee payment status.'}
          </p>

          <form onSubmit={needsSetup ? handleSetupSubmit : handleLoginSubmit} className="space-y-4">
            <div>
              <label htmlFor="adminPass" className="block text-sm font-medium text-slate-800 mb-1.5">
                {needsSetup ? 'Create Password' : 'Admin Password'}
              </label>
              <input
                id="adminPass"
                type="password"
                autoComplete={needsSetup ? 'new-password' : 'current-password'}
                placeholder={needsSetup ? 'Minimum 8 characters' : 'Enter admin password'}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg hover:border-slate-400 focus:border-blue-700"
                required
              />
            </div>

            {needsSetup && (
              <div>
                <label htmlFor="adminPassConfirm" className="block text-sm font-medium text-slate-800 mb-1.5">
                  Confirm Password
                </label>
                <input
                  id="adminPassConfirm"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Re-enter password"
                  value={confirmPasswordInput}
                  onChange={(e) => setConfirmPasswordInput(e.target.value)}
                  className="w-full h-11 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg hover:border-slate-400 focus:border-blue-700"
                  required
                />
              </div>
            )}

            {authError && (
              <div role="alert" className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{authError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors"
            >
              {authSubmitting
                ? needsSetup
                  ? 'Saving…'
                  : 'Signing in…'
                : needsSetup
                  ? 'Create Admin Account & Open Dashboard'
                  : 'Sign In to Dashboard'}
            </button>
          </form>

          
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold text-slate-900 tracking-tight">Admin Dashboard</h1>
          <p className="text-sm text-slate-600 mt-1 font-mono tabular-nums">
            Database: {formatBytes(stats.storage.databaseBytes)} · Uploads: {formatBytes(stats.storage.uploadsBytes)} ({stats.storage.uploadFileCount} files)
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void loadRegistrations(token, searchQuery, statusFilter)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={records.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </div>

      {/* 4-column flat hairline KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200 overflow-hidden">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Total Forms Submitted</p>
          <p className="text-2xl font-semibold text-slate-900 mt-1.5 font-mono tabular-nums">
            {stats.totalRegistrations}
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            Total Fee: {formatCurrencyINR(stats.totalFeeExpected)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Fees Paid</p>
          <p className="text-2xl font-semibold text-emerald-700 mt-1.5 font-mono tabular-nums">
            {stats.paidCount}
          </p>
          <p className="text-xs text-slate-600 mt-1 font-mono tabular-nums">
            Collected: {formatCurrencyINR(stats.totalFeeCollected)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Fees Pending</p>
          <p className="text-2xl font-semibold text-amber-700 mt-1.5 font-mono tabular-nums">
            {stats.pendingCount}
          </p>
          <p className="text-xs text-slate-600 mt-1 font-mono tabular-nums">
            Due: {formatCurrencyINR(stats.totalFeePending)}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Collection Rate</p>
          <p className="text-2xl font-semibold text-slate-900 mt-1.5 font-mono tabular-nums">
            {stats.collectionRate}%
          </p>
          <div className="mt-2 h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-700 transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(0, stats.collectionRate))}%` }}
            />
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
          <input
            type="text"
            placeholder="Search by name, Reg ID, mobile, school, district…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full h-10 pl-9 pr-3 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg hover:border-slate-400 focus:border-blue-700"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start md:self-auto" role="tablist" aria-label="Filter by fee status">
          {(
            [
              { key: 'all', label: `All (${stats.totalRegistrations})` },
              { key: 'paid', label: `Paid (${stats.paidCount})` },
              { key: 'pending', label: `Pending (${stats.pendingCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={statusFilter === tab.key}
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                statusFilter === tab.key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {dataError && (
        <div role="alert" className="flex items-start gap-2 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{dataError}</span>
        </div>
      )}

      {/* High-Density Data Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loadingData && records.length === 0 ? (
          <div className="p-8 space-y-3">
            {[1, 2, 3].map((row) => (
              <div key={row} className="h-10 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : records.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <h2 className="text-base font-semibold text-slate-900">No student registrations found</h2>
            <p className="text-sm text-slate-600 mt-1 max-w-md mx-auto">
              {searchQuery || statusFilter !== 'all'
                ? 'Try clearing your search term or switching the fee filter.'
                : 'Once students submit the registration form, their details, fee status, and uploaded documents will appear here.'}
            </p>
            {!searchQuery && statusFilter === 'all' && (
              <button
                type="button"
                onClick={onGoToRegister}
                className="mt-5 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors"
              >
                Open Registration Form
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-3 px-4 whitespace-nowrap">Reg ID</th>
                  <th className="py-3 px-4 whitespace-nowrap">Student</th>
                  <th className="py-3 px-4 whitespace-nowrap">Contact</th>
                  <th className="py-3 px-4 whitespace-nowrap">School &amp; District</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Fee</th>
                  <th className="py-3 px-4 whitespace-nowrap">Fee Status</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Reg. Date</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {records.map((student) => (
                  <tr key={student.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs font-medium text-slate-900 whitespace-nowrap tabular-nums">
                      {student.id}
                    </td>
                    <td className="py-3 px-4 min-w-[180px]">
                      <div className="font-medium text-slate-900 truncate max-w-[220px]">{student.name}</div>
                      <div className="text-xs text-slate-500 truncate max-w-[220px]">S/O {student.fatherName}</div>
                    </td>
                    <td className="py-3 px-4 min-w-[150px]">
                      <div className="font-mono text-xs text-slate-800 tabular-nums">{student.mobileNo}</div>
                      <div className="text-xs text-slate-500 truncate max-w-[180px]">{student.email}</div>
                    </td>
                    <td className="py-3 px-4 min-w-[180px]">
                      <div className="text-slate-900 truncate max-w-[220px]">{student.schoolName}</div>
                      <div className="text-xs text-slate-500 truncate max-w-[220px]">
                        {student.schoolDistrict}, {student.schoolState}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-medium text-slate-900 whitespace-nowrap tabular-nums">
                      {formatCurrencyINR(student.schoolFee)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {student.feeStatus === 'paid' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Paid
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          Pending
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
                      {formatDateDisplay(student.registrationDate)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openStudentDetail(student)}
                        className="text-xs font-medium text-blue-700 hover:text-blue-900 hover:underline"
                      >
                        View &amp; Verify
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Student Detail & Verification Drawer */}
      {selectedStudent && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-slate-900/40"
          role="dialog"
          aria-modal="true"
          aria-label={`Details for ${selectedStudent.name}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedStudent(null);
          }}
        >
          <div className="w-full max-w-2xl bg-white h-full overflow-y-auto border-l border-slate-200 flex flex-col">
            <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-white border-b border-slate-200">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{selectedStudent.name}</h2>
                <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                  {selectedStudent.id} · Registered {formatDateDisplay(selectedStudent.registrationDate)}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close detail panel"
                onClick={() => setSelectedStudent(null)}
                className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6 flex-1">
              {/* Fee Verification Control */}
              <form onSubmit={handleSaveFeeStatus} className="border border-slate-200 rounded-xl p-5 bg-slate-50/70 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">Fee Payment Verification</h3>
                  <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {formatCurrencyINR(selectedStudent.schoolFee)}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="feeStatusSelect" className="block text-xs font-medium text-slate-700 mb-1">
                      Payment Status
                    </label>
                    <select
                      id="feeStatusSelect"
                      value={editFeeStatus}
                      onChange={(e) => setEditFeeStatus(e.target.value as FeeStatus)}
                      className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="pending">Pending</option>
                      <option value="paid">Paid</option>
                    </select>
                  </div>

                  {editFeeStatus === 'paid' && (
                    <>
                      <div>
                        <label htmlFor="paymentModeSelect" className="block text-xs font-medium text-slate-700 mb-1">
                          Payment Mode
                        </label>
                        <select
                          id="paymentModeSelect"
                          value={editPaymentMode}
                          onChange={(e) => setEditPaymentMode(e.target.value as PaymentMode)}
                          className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
                        >
                          {PAYMENT_MODES.map((mode) => (
                            <option key={mode} value={mode}>
                              {mode}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="paymentDateInput" className="block text-xs font-medium text-slate-700 mb-1">
                          Payment Date
                        </label>
                        <input
                          id="paymentDateInput"
                          type="date"
                          value={editPaymentDate}
                          onChange={(e) => setEditPaymentDate(e.target.value)}
                          className="w-full h-10 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg tabular-nums"
                        />
                      </div>
                      <div>
                        <label htmlFor="paymentNoteInput" className="block text-xs font-medium text-slate-700 mb-1">
                          Receipt / UTR Note
                        </label>
                        <input
                          id="paymentNoteInput"
                          type="text"
                          placeholder="Optional reference number"
                          value={editPaymentNote}
                          onChange={(e) => setEditPaymentNote(e.target.value)}
                          className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
                        />
                      </div>
                    </>
                  )}
                </div>

                {modalMessage && (
                  <p className="text-xs font-medium text-slate-800">{modalMessage}</p>
                )}

                <button
                  type="submit"
                  disabled={savingUpdate}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors"
                >
                  {savingUpdate ? 'Saving…' : 'Save Fee Status'}
                </button>
              </form>

              {/* Uploaded Documents */}
              <section>
                <h3 className="text-sm font-semibold text-slate-900 mb-3">Uploaded Documents</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <ProtectedDocumentCard
                    token={token}
                    filename={selectedStudent.aadhaarPhotoFile}
                    label="Aadhaar Card Photo"
                    sizeBytes={selectedStudent.aadhaarPhotoSizeBytes}
                    onZoom={(url, label) => setZoomedDoc({ url, label })}
                  />
                  <ProtectedDocumentCard
                    token={token}
                    filename={selectedStudent.feeCardPhotoFile}
                    label="Student Fee Card"
                    sizeBytes={selectedStudent.feeCardPhotoSizeBytes}
                    onZoom={(url, label) => setZoomedDoc({ url, label })}
                  />
                </div>
              </section>

              {/* Personal & Address Details */}
              <section className="border-t border-slate-200 pt-5">
                <h3 className="text-sm font-semibold text-slate-900 mb-3">Personal &amp; Address Details</h3>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3.5 text-sm">
                  <div>
                    <dt className="text-xs text-slate-500">Father&apos;s Name</dt>
                    <dd className="text-slate-900 mt-0.5">{selectedStudent.fatherName}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Occupation</dt>
                    <dd className="text-slate-900 mt-0.5">{selectedStudent.occupation}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Mobile No</dt>
                    <dd className="font-mono text-slate-900 tabular-nums mt-0.5">{selectedStudent.mobileNo}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Email</dt>
                    <dd className="text-slate-900 mt-0.5 break-all">{selectedStudent.email}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Aadhaar Number</dt>
                    <dd className="mt-0.5 flex items-center gap-2">
                      <span className="font-mono text-slate-900 tabular-nums">
                        {showFullAadhar
                          ? formatAadharDisplay(selectedStudent.aadharNo)
                          : maskAadhar(selectedStudent.aadharNo)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowFullAadhar((v) => !v)}
                        className="text-xs text-blue-700 hover:underline inline-flex items-center gap-1"
                      >
                        {showFullAadhar ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        {showFullAadhar ? 'Hide' : 'Reveal'}
                      </button>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Address</dt>
                    <dd className="text-slate-900 mt-0.5">
                      {selectedStudent.district}, {selectedStudent.state} —{' '}
                      <span className="font-mono tabular-nums">{selectedStudent.pinCode}</span>
                    </dd>
                  </div>
                </dl>
              </section>

              {/* School Details */}
              <section className="border-t border-slate-200 pt-5">
                <h3 className="text-sm font-semibold text-slate-900 mb-3">School Details</h3>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3.5 text-sm">
                  <div>
                    <dt className="text-xs text-slate-500">School Name</dt>
                    <dd className="text-slate-900 mt-0.5">{selectedStudent.schoolName}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">School Contact No</dt>
                    <dd className="font-mono text-slate-900 tabular-nums mt-0.5">{selectedStudent.schoolContactNo}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">School Location</dt>
                    <dd className="text-slate-900 mt-0.5">
                      {selectedStudent.schoolDistrict}, {selectedStudent.schoolState} —{' '}
                      <span className="font-mono tabular-nums">{selectedStudent.schoolPinCode}</span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">School Fee</dt>
                    <dd className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                      {formatCurrencyINR(selectedStudent.schoolFee)}
                    </dd>
                  </div>
                </dl>
              </section>

              {/* Danger Zone: Delete */}
              <section className="border-t border-slate-200 pt-5">
                {confirmDeleteId === selectedStudent.id ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-red-50 border border-red-200">
                    <span className="text-xs text-red-900">
                      Permanently delete this student record and both uploaded document images?
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={deleting}
                        onClick={() => void handleDeleteRecord(selectedStudent.id)}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-red-700 rounded-md hover:bg-red-800 disabled:opacity-60"
                      >
                        {deleting ? 'Deleting…' : 'Confirm Delete'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(selectedStudent.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 hover:text-red-900"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Delete student record
                  </button>
                )}
              </section>
            </div>
          </div>
        </div>
      )}

      {/* Full-size Image Lightbox */}
      {zoomedDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85"
          role="dialog"
          aria-modal="true"
          aria-label={zoomedDoc.label}
          onClick={() => setZoomedDoc(null)}
        >
          <div className="relative max-w-4xl w-full bg-white rounded-xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
              <span className="text-sm font-medium text-slate-900">{zoomedDoc.label}</span>
              <button
                type="button"
                aria-label="Close image preview"
                onClick={() => setZoomedDoc(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 bg-slate-100 flex items-center justify-center max-h-[80vh] overflow-auto">
              <img
                src={zoomedDoc.url}
                alt={zoomedDoc.label}
                referrerPolicy="no-referrer"
                className="max-h-[72vh] max-w-full object-contain rounded"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
