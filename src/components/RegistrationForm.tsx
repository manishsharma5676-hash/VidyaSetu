import React, { useRef, useState } from 'react';
import { CheckCircle2, FileImage, Printer, Upload, X, AlertCircle } from 'lucide-react';
import {
  formatAadharDisplay,
  formatBytes,
  formatCurrencyINR,
  formatDateDisplay,
  getTodayISO,
  INDIAN_STATES,
} from '../constants';
import type { RegistrationReceipt } from '../types';
import { ApiError, submitRegistration } from '../utils/api';
import { compressImageFile, type CompressedImageResult } from '../utils/imageCompress';



interface FormState {
  registrationDate: string;
  name: string;
  fatherName: string;
  mobileNo: string;
  email: string;
  district: string;
  state: string;
  pinCode: string;
  occupation: string;
  aadharNo: string;
  schoolName: string;
  schoolContactNo: string;
  schoolDistrict: string;
  schoolState: string;
  schoolPinCode: string;
  schoolFee: string;
}

const initialFormState = (): FormState => ({
  registrationDate: getTodayISO(),
  name: '',
  fatherName: '',
  mobileNo: '',
  email: '',
  district: '',
  state: '',
  pinCode: '',
  occupation: '',
  aadharNo: '',
  schoolName: '',
  schoolContactNo: '',
  schoolDistrict: '',
  schoolState: '',
  schoolPinCode: '',
  schoolFee: '',
});

const inputClass = (hasError?: boolean) =>
  `w-full h-11 px-3.5 text-sm text-slate-900 bg-white border rounded-lg transition-colors placeholder:text-slate-400 ${
    hasError
      ? 'border-red-400 focus:border-red-600'
      : 'border-slate-300 hover:border-slate-400 focus:border-blue-700'
  }`;

const labelClass = 'block text-sm font-medium text-slate-800 mb-1.5';

export const RegistrationForm: React.FC<RegistrationFormProps> = ({
  onGoToStatus,
 
}) => {
  const [form, setForm] = useState<FormState>(initialFormState);
  const [aadhaarImage, setAadhaarImage] = useState<CompressedImageResult | null>(null);
  const [feeCardImage, setFeeCardImage] = useState<CompressedImageResult | null>(null);
  const [compressingDoc, setCompressingDoc] = useState<'aadhaar' | 'feeCard' | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<RegistrationReceipt | null>(null);

  const aadhaarInputRef = useRef<HTMLInputElement>(null);
  const feeCardInputRef = useRef<HTMLInputElement>(null);

  const updateField = (key: keyof FormState, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleFileChange = async (kind: 'aadhaar' | 'feeCard', file: File | undefined) => {
    if (!file) return;
    const errorKey = kind === 'aadhaar' ? 'aadhaarCardPhoto' : 'studentFeeCard';
    setCompressingDoc(kind);
    setErrors((prev) => {
      const next = { ...prev };
      delete next[errorKey];
      return next;
    });
    try {
      const compressed = await compressImageFile(file);
      if (kind === 'aadhaar') {
        setAadhaarImage(compressed);
      } else {
        setFeeCardImage(compressed);
      }
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        [errorKey]: err instanceof Error ? err.message : 'Unable to process image.',
      }));
    } finally {
      setCompressingDoc(null);
    }
  };

  const validateClient = (): Record<string, string> => {
    const next: Record<string, string> = {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.registrationDate)) {
      next.registrationDate = 'Select a valid registration date.';
    }
    if (form.name.trim().length < 2) next.name = 'Enter full student name.';
    if (form.fatherName.trim().length < 2) next.fatherName = "Enter father's full name.";
    if (!/^\d{10}$/.test(form.mobileNo.replace(/\D/g, ''))) {
      next.mobileNo = 'Enter a 10-digit mobile number.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      next.email = 'Enter a valid email address.';
    }
    if (form.district.trim().length < 2) next.district = 'Enter district.';
    if (form.state.trim().length < 2) next.state = 'Select or enter state.';
    if (!/^\d{6}$/.test(form.pinCode.replace(/\D/g, ''))) {
      next.pinCode = 'Enter a 6-digit pin code.';
    }
    if (form.occupation.trim().length < 2) next.occupation = 'Enter occupation.';
    if (!/^\d{12}$/.test(form.aadharNo.replace(/\D/g, ''))) {
      next.aadharNo = 'Enter a 12-digit Aadhaar number.';
    }
    if (form.schoolName.trim().length < 2) next.schoolName = 'Enter school name.';
    if (!/^\d{10}$/.test(form.schoolContactNo.replace(/\D/g, ''))) {
      next.schoolContactNo = 'Enter a 10-digit school contact number.';
    }
    if (form.schoolDistrict.trim().length < 2) next.schoolDistrict = 'Enter school district.';
    if (form.schoolState.trim().length < 2) next.schoolState = 'Select or enter school state.';
    if (!/^\d{6}$/.test(form.schoolPinCode.replace(/\D/g, ''))) {
      next.schoolPinCode = 'Enter a 6-digit school pin code.';
    }
    const feeValue = Number(form.schoolFee);
    if (!Number.isFinite(feeValue) || feeValue <= 0) {
      next.schoolFee = 'Enter a valid school fee amount.';
    }
    if (!aadhaarImage) {
      next.aadhaarCardPhoto = 'Upload Aadhaar Card photo.';
    }
    if (!feeCardImage) {
      next.studentFeeCard = 'Upload Student Fee Card image.';
    }
    return next;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    const clientErrors = validateClient();
    if (Object.keys(clientErrors).length > 0) {
      setErrors(clientErrors);
      setSubmitError('Please fill in all required fields correctly before submitting.');
      return;
    }

    if (!aadhaarImage || !feeCardImage) return;

    setIsSubmitting(true);
    try {
      const saved = await submitRegistration({
        registrationDate: form.registrationDate,
        name: form.name.trim(),
        fatherName: form.fatherName.trim(),
        mobileNo: form.mobileNo.replace(/\D/g, ''),
        email: form.email.trim(),
        district: form.district.trim(),
        state: form.state.trim(),
        pinCode: form.pinCode.replace(/\D/g, ''),
        occupation: form.occupation.trim(),
        aadharNo: form.aadharNo.replace(/\D/g, ''),
        schoolName: form.schoolName.trim(),
        schoolContactNo: form.schoolContactNo.replace(/\D/g, ''),
        schoolDistrict: form.schoolDistrict.trim(),
        schoolState: form.schoolState.trim(),
        schoolPinCode: form.schoolPinCode.replace(/\D/g, ''),
        schoolFee: Number(form.schoolFee),
        aadhaarCardPhoto: aadhaarImage.dataUrl,
        studentFeeCard: feeCardImage.dataUrl,
      });
      setReceipt(saved);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors) {
        setErrors(err.fieldErrors);
      }
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to save registration. Please try again.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    setForm(initialFormState());
    setAadhaarImage(null);
    setFeeCardImage(null);
    setErrors({});
    setSubmitError('');
    setReceipt(null);
    if (aadhaarInputRef.current) aadhaarInputRef.current.value = '';
    if (feeCardInputRef.current) feeCardInputRef.current.value = '';
  };

  if (receipt) {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="bg-white border border-slate-200 rounded-xl p-8">
          <div className="flex items-start gap-3 mb-6">
            <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
                Registration submitted successfully
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                Aapka student form aur documents save ho chuke hain. Neeche diya gaya Registration ID note kar lein.
              </p>
            </div>
          </div>

          <div className="border-t border-b border-slate-200 py-5 mb-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-slate-500 text-xs mb-1">Registration ID</p>
              <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums">{receipt.id}</p>
            </div>
            <div>
              <p className="text-slate-500 text-xs mb-1">Fee Verification Status</p>
              <p className="font-medium text-amber-700">Pending verification</p>
            </div>
            <div>
              <p className="text-slate-500 text-xs mb-1">Student Name</p>
              <p className="font-medium text-slate-900">{receipt.name}</p>
            </div>
            <div>
              <p className="text-slate-500 text-xs mb-1">Registration Date</p>
              <p className="font-mono text-slate-900 tabular-nums">{formatDateDisplay(receipt.registrationDate)}</p>
            </div>
            <div>
              <p className="text-slate-500 text-xs mb-1">School Name</p>
              <p className="font-medium text-slate-900">{receipt.schoolName}</p>
            </div>
            <div>
              <p className="text-slate-500 text-xs mb-1">School Fee</p>
              <p className="font-mono font-semibold text-slate-900 tabular-nums">
                {formatCurrencyINR(receipt.schoolFee)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 no-print">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              Print Receipt
            </button>
            <button
              type="button"
              onClick={() => onGoToStatus(receipt.id)}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              Check Status
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="px-4 py-2.5 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Submit Another Form
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold text-slate-900 tracking-tight">
            Student Registration Form
          </h1>
          <p className="text-sm text-slate-600 mt-1.5 max-w-2xl">
            Fill in your personal, address, and school details below and upload your Aadhaar Card and Student Fee Card.
  
          </p>
        </div>
        
      </div>

      <form onSubmit={handleSubmit} noValidate className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-8">
        {submitError && (
          <div role="alert" className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" aria-hidden="true" />
            <span>{submitError}</span>
          </div>
        )}

        {/* Section 1: Personal Details */}
        <section>
          <div className="mb-5">
            <h2 className="text-lg font-semibold text-slate-900">Personal Details</h2>
            <p className="text-xs text-slate-500 mt-0.5">All fields marked with * are required.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label htmlFor="registrationDate" className={labelClass}>
                Registration Date: <span className="text-red-600">*</span>
              </label>
              <input
                id="registrationDate"
                type="date"
                value={form.registrationDate}
                onChange={(e) => updateField('registrationDate', e.target.value)}
                className={`${inputClass(Boolean(errors.registrationDate))} font-mono tabular-nums`}
              />
              {errors.registrationDate && <p className="mt-1 text-xs text-red-700">{errors.registrationDate}</p>}
            </div>

            <div className="hidden md:block" aria-hidden="true" />

            <div>
              <label htmlFor="name" className={labelClass}>
                Name: <span className="text-red-600">*</span>
              </label>
              <input
                id="name"
                type="text"
                autoComplete="name"
                placeholder="Enter student full name"
                value={form.name}
                onChange={(e) => updateField('name', e.target.value)}
                className={inputClass(Boolean(errors.name))}
              />
              {errors.name && <p className="mt-1 text-xs text-red-700">{errors.name}</p>}
            </div>

            <div>
              <label htmlFor="fatherName" className={labelClass}>
                Father&apos;s Name: <span className="text-red-600">*</span>
              </label>
              <input
                id="fatherName"
                type="text"
                placeholder="Enter father's full name"
                value={form.fatherName}
                onChange={(e) => updateField('fatherName', e.target.value)}
                className={inputClass(Boolean(errors.fatherName))}
              />
              {errors.fatherName && <p className="mt-1 text-xs text-red-700">{errors.fatherName}</p>}
            </div>

            <div>
              <label htmlFor="mobileNo" className={labelClass}>
                Mobile No: <span className="text-red-600">*</span>
              </label>
              <input
                id="mobileNo"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                placeholder="10-digit mobile number"
                value={form.mobileNo}
                onChange={(e) => updateField('mobileNo', e.target.value.replace(/\D/g, '').slice(0, 10))}
                className={`${inputClass(Boolean(errors.mobileNo))} font-mono tabular-nums`}
              />
              {errors.mobileNo && <p className="mt-1 text-xs text-red-700">{errors.mobileNo}</p>}
            </div>

            <div>
              <label htmlFor="email" className={labelClass}>
                Email: <span className="text-red-600">*</span>
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="student@example.com"
                value={form.email}
                onChange={(e) => updateField('email', e.target.value)}
                className={inputClass(Boolean(errors.email))}
              />
              {errors.email && <p className="mt-1 text-xs text-red-700">{errors.email}</p>}
            </div>
          </div>
        </section>

        <hr className="border-slate-200" />

        {/* Section 2: Address */}
        <section>
          <h2 className="text-lg font-semibold text-slate-900 mb-5">Address</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div>
              <label htmlFor="district" className={labelClass}>
                District: <span className="text-red-600">*</span>
              </label>
              <input
                id="district"
                type="text"
                placeholder="e.g. Jaipur"
                value={form.district}
                onChange={(e) => updateField('district', e.target.value)}
                className={inputClass(Boolean(errors.district))}
              />
              {errors.district && <p className="mt-1 text-xs text-red-700">{errors.district}</p>}
            </div>

            <div>
              <label htmlFor="state" className={labelClass}>
                State: <span className="text-red-600">*</span>
              </label>
              <input
                id="state"
                type="text"
                list="indian-states-list"
                placeholder="Select or type state"
                value={form.state}
                onChange={(e) => updateField('state', e.target.value)}
                className={inputClass(Boolean(errors.state))}
              />
              {errors.state && <p className="mt-1 text-xs text-red-700">{errors.state}</p>}
            </div>

            <div>
              <label htmlFor="pinCode" className={labelClass}>
                Pin Code: <span className="text-red-600">*</span>
              </label>
              <input
                id="pinCode"
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="6-digit pin code"
                value={form.pinCode}
                onChange={(e) => updateField('pinCode', e.target.value.replace(/\D/g, '').slice(0, 6))}
                className={`${inputClass(Boolean(errors.pinCode))} font-mono tabular-nums`}
              />
              {errors.pinCode && <p className="mt-1 text-xs text-red-700">{errors.pinCode}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-5">
            <div>
              <label htmlFor="occupation" className={labelClass}>
                Occupation: <span className="text-red-600">*</span>
              </label>
              <input
                id="occupation"
                type="text"
                placeholder="e.g. Student, Farmer, Private Job"
                value={form.occupation}
                onChange={(e) => updateField('occupation', e.target.value)}
                className={inputClass(Boolean(errors.occupation))}
              />
              {errors.occupation && <p className="mt-1 text-xs text-red-700">{errors.occupation}</p>}
            </div>

            <div>
              <label htmlFor="aadharNo" className={labelClass}>
                Aadhar No: <span className="text-red-600">*</span>
              </label>
              <input
                id="aadharNo"
                type="text"
                inputMode="numeric"
                maxLength={14}
                placeholder="XXXX XXXX XXXX"
                value={formatAadharDisplay(form.aadharNo)}
                onChange={(e) => updateField('aadharNo', e.target.value.replace(/\D/g, '').slice(0, 12))}
                className={`${inputClass(Boolean(errors.aadharNo))} font-mono tabular-nums`}
              />
              {errors.aadharNo && <p className="mt-1 text-xs text-red-700">{errors.aadharNo}</p>}
            </div>
          </div>
        </section>

        <hr className="border-slate-200" />

        {/* Section 3: School Details */}
        <section>
          <h2 className="text-lg font-semibold text-slate-900 mb-5">School Details</h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label htmlFor="schoolName" className={labelClass}>
                School Name: <span className="text-red-600">*</span>
              </label>
              <input
                id="schoolName"
                type="text"
                placeholder="Enter school or institute name"
                value={form.schoolName}
                onChange={(e) => updateField('schoolName', e.target.value)}
                className={inputClass(Boolean(errors.schoolName))}
              />
              {errors.schoolName && <p className="mt-1 text-xs text-red-700">{errors.schoolName}</p>}
            </div>

            <div>
              <label htmlFor="schoolContactNo" className={labelClass}>
                School Contact No: <span className="text-red-600">*</span>
              </label>
              <input
                id="schoolContactNo"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                placeholder="10-digit contact number"
                value={form.schoolContactNo}
                onChange={(e) => updateField('schoolContactNo', e.target.value.replace(/\D/g, '').slice(0, 10))}
                className={`${inputClass(Boolean(errors.schoolContactNo))} font-mono tabular-nums`}
              />
              {errors.schoolContactNo && <p className="mt-1 text-xs text-red-700">{errors.schoolContactNo}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mt-5">
            <div>
              <label htmlFor="schoolDistrict" className={labelClass}>
                School District: <span className="text-red-600">*</span>
              </label>
              <input
                id="schoolDistrict"
                type="text"
                placeholder="School district"
                value={form.schoolDistrict}
                onChange={(e) => updateField('schoolDistrict', e.target.value)}
                className={inputClass(Boolean(errors.schoolDistrict))}
              />
              {errors.schoolDistrict && <p className="mt-1 text-xs text-red-700">{errors.schoolDistrict}</p>}
            </div>

            <div>
              <label htmlFor="schoolState" className={labelClass}>
                School State: <span className="text-red-600">*</span>
              </label>
              <input
                id="schoolState"
                type="text"
                list="indian-states-list"
                placeholder="Select or type state"
                value={form.schoolState}
                onChange={(e) => updateField('schoolState', e.target.value)}
                className={inputClass(Boolean(errors.schoolState))}
              />
              {errors.schoolState && <p className="mt-1 text-xs text-red-700">{errors.schoolState}</p>}
            </div>

            <div>
              <label htmlFor="schoolPinCode" className={labelClass}>
                School Pin Code: <span className="text-red-600">*</span>
              </label>
              <input
                id="schoolPinCode"
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="6-digit pin code"
                value={form.schoolPinCode}
                onChange={(e) => updateField('schoolPinCode', e.target.value.replace(/\D/g, '').slice(0, 6))}
                className={`${inputClass(Boolean(errors.schoolPinCode))} font-mono tabular-nums`}
              />
              {errors.schoolPinCode && <p className="mt-1 text-xs text-red-700">{errors.schoolPinCode}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-5">
            <div>
              <label htmlFor="schoolFee" className={labelClass}>
                School Fee (₹): <span className="text-red-600">*</span>
              </label>
              <input
                id="schoolFee"
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                placeholder="e.g. 5500"
                value={form.schoolFee}
                onChange={(e) => updateField('schoolFee', e.target.value)}
                className={`${inputClass(Boolean(errors.schoolFee))} font-mono tabular-nums`}
              />
              {errors.schoolFee && <p className="mt-1 text-xs text-red-700">{errors.schoolFee}</p>}
            </div>
          </div>
        </section>

        <hr className="border-slate-200" />

        {/* Section 4: Upload Documents */}
        <section>
          <div className="mb-5">
            <h2 className="text-lg font-semibold text-slate-900">Upload Documents</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Accepted formats: JPG, PNG, or WebP. Photos are compressed automatically in your browser before saving privately for admin verification.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Aadhaar Card Photo */}
            <div>
              <label htmlFor="aadhaarUpload" className={labelClass}>
                Aadhaar Card Photo: <span className="text-red-600">*</span>
              </label>
              <input
                ref={aadhaarInputRef}
                id="aadhaarUpload"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(e) => void handleFileChange('aadhaar', e.target.files?.[0])}
              />
              {!aadhaarImage ? (
                <button
                  type="button"
                  onClick={() => aadhaarInputRef.current?.click()}
                  className={`w-full h-36 px-4 flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed text-center transition-colors ${
                    errors.aadhaarCardPhoto
                      ? 'border-red-400 bg-red-50/40 hover:bg-red-50/70'
                      : 'border-slate-300 bg-slate-50 hover:bg-slate-100'
                  }`}
                >
                  <Upload className="w-5 h-5 text-slate-500" aria-hidden="true" />
                  <span className="text-sm font-medium text-slate-800">
                    {compressingDoc === 'aadhaar' ? 'Compressing image…' : 'Choose Aadhaar photo'}
                  </span>
                  <span className="text-xs text-slate-500">JPG, PNG or WebP</span>
                </button>
              ) : (
                <div className="border border-slate-200 rounded-lg p-3 bg-slate-50">
                  <div className="flex items-start gap-3">
                    <img
                      src={aadhaarImage.dataUrl}
                      alt="Aadhaar card preview"
                      className="w-20 h-16 object-cover rounded border border-slate-200 bg-white shrink-0"
                    />
                    <div className="min-w-0 flex-1 text-xs">
                      <p className="font-medium text-slate-900 truncate">{aadhaarImage.fileName}</p>
                      <p className="text-slate-600 mt-1 font-mono tabular-nums">
                        {formatBytes(aadhaarImage.originalBytes)} → {formatBytes(aadhaarImage.compressedBytes)}
                      </p>
                      <button
                        type="button"
                        onClick={() => aadhaarInputRef.current?.click()}
                        className="mt-1.5 text-blue-700 hover:underline font-medium"
                      >
                        Replace file
                      </button>
                    </div>
                    <button
                      type="button"
                      aria-label="Remove Aadhaar photo"
                      onClick={() => {
                        setAadhaarImage(null);
                        if (aadhaarInputRef.current) aadhaarInputRef.current.value = '';
                      }}
                      className="p-1 text-slate-400 hover:text-slate-700"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
              {errors.aadhaarCardPhoto && <p className="mt-1 text-xs text-red-700">{errors.aadhaarCardPhoto}</p>}
            </div>

            {/* Student Fee Card */}
            <div>
              <label htmlFor="feeCardUpload" className={labelClass}>
                Student Fee Card: <span className="text-red-600">*</span>
              </label>
              <input
                ref={feeCardInputRef}
                id="feeCardUpload"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(e) => void handleFileChange('feeCard', e.target.files?.[0])}
              />
              {!feeCardImage ? (
                <button
                  type="button"
                  onClick={() => feeCardInputRef.current?.click()}
                  className={`w-full h-36 px-4 flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed text-center transition-colors ${
                    errors.studentFeeCard
                      ? 'border-red-400 bg-red-50/40 hover:bg-red-50/70'
                      : 'border-slate-300 bg-slate-50 hover:bg-slate-100'
                  }`}
                >
                  <FileImage className="w-5 h-5 text-slate-500" aria-hidden="true" />
                  <span className="text-sm font-medium text-slate-800">
                    {compressingDoc === 'feeCard' ? 'Compressing image…' : 'Choose Fee Card photo'}
                  </span>
                  <span className="text-xs text-slate-500">JPG, PNG or WebP</span>
                </button>
              ) : (
                <div className="border border-slate-200 rounded-lg p-3 bg-slate-50">
                  <div className="flex items-start gap-3">
                    <img
                      src={feeCardImage.dataUrl}
                      alt="Student fee card preview"
                      className="w-20 h-16 object-cover rounded border border-slate-200 bg-white shrink-0"
                    />
                    <div className="min-w-0 flex-1 text-xs">
                      <p className="font-medium text-slate-900 truncate">{feeCardImage.fileName}</p>
                      <p className="text-slate-600 mt-1 font-mono tabular-nums">
                        {formatBytes(feeCardImage.originalBytes)} → {formatBytes(feeCardImage.compressedBytes)}
                      </p>
                      <button
                        type="button"
                        onClick={() => feeCardInputRef.current?.click()}
                        className="mt-1.5 text-blue-700 hover:underline font-medium"
                      >
                        Replace file
                      </button>
                    </div>
                    <button
                      type="button"
                      aria-label="Remove Fee Card photo"
                      onClick={() => {
                        setFeeCardImage(null);
                        if (feeCardInputRef.current) feeCardInputRef.current.value = '';
                      }}
                      className="p-1 text-slate-400 hover:text-slate-700"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
              {errors.studentFeeCard && <p className="mt-1 text-xs text-red-700">{errors.studentFeeCard}</p>}
            </div>
          </div>
        </section>

        <datalist id="indian-states-list">
          {INDIAN_STATES.map((st) => (
            <option key={st} value={st} />
          ))}
        </datalist>

        <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-xs text-slate-500">
            Your uploaded Aadhaar and Fee Card images are restricted to authenticated admin review only.
          </p>
          <button
            type="submit"
            disabled={isSubmitting || compressingDoc !== null}
            className="px-7 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            {isSubmitting ? 'Submitting…' : 'Submit Registration'}
          </button>
        </div>
      </form>
    </div>
  );
};
