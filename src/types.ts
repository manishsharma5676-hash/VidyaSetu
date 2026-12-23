export type FeeStatus = 'pending' | 'paid';

export type PaymentMode = 'UPI' | 'Cash' | 'Bank Transfer' | 'Card' | 'Cheque' | '';

export interface StudentRecord {
  id: string;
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
  schoolFee: number;
  aadhaarPhotoFile: string;
  feeCardPhotoFile: string;
  aadhaarPhotoSizeBytes: number;
  feeCardPhotoSizeBytes: number;
  feeStatus: FeeStatus;
  paymentMode: PaymentMode;
  paymentDate: string;
  paymentNote: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudentSubmissionPayload {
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
  schoolFee: number;
  aadhaarCardPhoto: string;
  studentFeeCard: string;
}

export interface RegistrationReceipt {
  id: string;
  name: string;
  schoolName: string;
  schoolFee: number;
  registrationDate: string;
  feeStatus: FeeStatus;
  createdAt: string;
}

export interface StatusCheckResult {
  id: string;
  name: string;
  schoolName: string;
  schoolFee: number;
  registrationDate: string;
  feeStatus: FeeStatus;
  paymentMode: PaymentMode;
  paymentDate: string;
  paymentNote: string;
  createdAt: string;
}

export interface AdminStats {
  totalRegistrations: number;
  paidCount: number;
  pendingCount: number;
  totalFeeExpected: number;
  totalFeeCollected: number;
  totalFeePending: number;
  collectionRate: number;
  storage: {
    databaseBytes: number;
    uploadsBytes: number;
    uploadFileCount: number;
    totalBytes: number;
  };
}

export interface AdminAuthStatus {
  configured: boolean;
  envManaged: boolean;
  authenticated: boolean;
}

export type AppView = 'register' | 'status' | 'guide' | 'admin';
