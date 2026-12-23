import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, Search } from 'lucide-react';
import { formatCurrencyINR, formatDateDisplay } from '../constants';
import type { StatusCheckResult } from '../types';
import { checkRegistrationStatus } from '../utils/api';

interface StatusCheckProps {
  initialRegistrationId?: string;
}

export const StatusCheck: React.FC<StatusCheckProps> = ({ initialRegistrationId = '' }) => {
  const [registrationId, setRegistrationId] = useState(initialRegistrationId);
  const [mobileNo, setMobileNo] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<StatusCheckResult | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResult(null);
    setLoading(true);
    try {
      const data = await checkRegistrationStatus(registrationId.trim(), mobileNo.replace(/\D/g, ''));
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No matching registration found.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto">
      <div className="mb-7">
        <h1 className="text-3xl font-semibold text-slate-900 tracking-tight">Check Registration Status</h1>
        <p className="text-sm text-slate-600 mt-1.5">
          Enter your Registration ID and registered mobile number to verify your fee payment status.
          For privacy, Aadhaar details and uploaded documents are not displayed here.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div>
          <label htmlFor="statusRegId" className="block text-sm font-medium text-slate-800 mb-1.5">
            Registration ID
          </label>
          <input
            id="statusRegId"
            type="text"
            placeholder="e.g. VS-2026-0001"
            value={registrationId}
            onChange={(e) => setRegistrationId(e.target.value.toUpperCase())}
            className="w-full h-11 px-3.5 text-sm font-mono uppercase text-slate-900 bg-white border border-slate-300 rounded-lg hover:border-slate-400 focus:border-blue-700"
            required
          />
        </div>

        <div>
          <label htmlFor="statusMobile" className="block text-sm font-medium text-slate-800 mb-1.5">
            Registered Mobile No
          </label>
          <input
            id="statusMobile"
            type="tel"
            inputMode="numeric"
            maxLength={10}
            placeholder="10-digit mobile number"
            value={mobileNo}
            onChange={(e) => setMobileNo(e.target.value.replace(/\D/g, '').slice(0, 10))}
            className="w-full h-11 px-3.5 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg hover:border-slate-400 focus:border-blue-700"
            required
          />
        </div>

        {error && (
          <div role="alert" className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors"
        >
          <Search className="w-4 h-4" aria-hidden="true" />
          {loading ? 'Checking…' : 'Check Status'}
        </button>
      </form>

      {result && (
        <div className="mt-6 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <p className="text-xs text-slate-500">Registration ID</p>
              <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums">{result.id}</p>
            </div>
            <div className="flex items-center gap-1.5 text-sm font-semibold">
              {result.feeStatus === 'paid' ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                  <span className="text-emerald-700">Fee Paid</span>
                </>
              ) : (
                <>
                  <Clock className="w-4 h-4 text-amber-700" aria-hidden="true" />
                  <span className="text-amber-700">Fee Pending</span>
                </>
              )}
            </div>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 text-sm">
            <div>
              <dt className="text-xs text-slate-500">Student Name</dt>
              <dd className="font-medium text-slate-900 mt-0.5">{result.name}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Registration Date</dt>
              <dd className="font-mono text-slate-900 tabular-nums mt-0.5">{formatDateDisplay(result.registrationDate)}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">School</dt>
              <dd className="font-medium text-slate-900 mt-0.5">{result.schoolName}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">School Fee</dt>
              <dd className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">{formatCurrencyINR(result.schoolFee)}</dd>
            </div>
            {result.feeStatus === 'paid' && (
              <>
                <div>
                  <dt className="text-xs text-slate-500">Payment Mode</dt>
                  <dd className="text-slate-900 mt-0.5">{result.paymentMode || '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Payment Date</dt>
                  <dd className="font-mono text-slate-900 tabular-nums mt-0.5">{formatDateDisplay(result.paymentDate)}</dd>
                </div>
              </>
            )}
          </dl>
        </div>
      )}
    </div>
  );
};
