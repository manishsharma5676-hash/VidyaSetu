import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const STUDENTS_FILE = path.resolve(DATA_DIR, 'students.json');
const ADMIN_FILE = path.resolve(DATA_DIR, 'admin.json');

const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim();
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const SUPABASE_BUCKET = 'student-documents';
const USE_SUPABASE = SUPABASE_URL.length > 0 && SUPABASE_SERVICE_ROLE_KEY.length > 0;

const supabase: SupabaseClient | null = USE_SUPABASE
  ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  : null;

const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB per image after client compression
const ALLOWED_PAYMENT_MODES = new Set(['UPI', 'Cash', 'Bank Transfer', 'Card', 'Cheque', '']);
const DOC_FILENAME_REGEX = /^VS-\d{4}-\d{4,6}-(aadhaar|feecard)\.(jpg|png|webp)$/;

interface StoredStudent {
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
  feeStatus: 'pending' | 'paid';
  paymentMode: string;
  paymentDate: string;
  paymentNote: string;
  createdAt: string;
  updatedAt: string;
}

interface SupabaseStudentRow {
  id: string;
  registration_date: string;
  name: string;
  father_name: string;
  mobile_no: string;
  email: string;
  district: string;
  state: string;
  pin_code: string;
  occupation: string;
  aadhar_no: string;
  school_name: string;
  school_contact_no: string;
  school_district: string;
  school_state: string;
  school_pin_code: string;
  school_fee: number | string;
  aadhaar_photo_file: string;
  fee_card_photo_file: string;
  aadhaar_photo_size_bytes: number;
  fee_card_photo_size_bytes: number;
  fee_status: 'pending' | 'paid';
  payment_mode: string;
  payment_date: string;
  payment_note: string;
  created_at: string;
  updated_at: string;
}

interface AdminCredentialFile {
  salt: string;
  hash: string;
  createdAt: string;
}

interface SessionEntry {
  expiresAt: number;
  createdAt: number;
}

// Active server-side sessions (in-memory, revoked on logout or expiry).
const activeSessions = new Map<string, SessionEntry>();

// Simple brute-force protection for admin login/setup endpoints.
const failedAuthAttempts = new Map<string, { count: number; resetAt: number }>();

function ensureLocalStorageReady(): void {
  if (!USE_SUPABASE) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    if (!fs.existsSync(STUDENTS_FILE)) {
      fs.writeFileSync(STUDENTS_FILE, JSON.stringify([], null, 2), 'utf8');
    }
  } else {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

ensureLocalStorageReady();

function atomicWriteJson(targetPath: string, data: unknown): void {
  const dir = path.dirname(targetPath);
  const tmpPath = path.join(dir, `.${path.basename(targetPath)}.${crypto.randomBytes(6).toString('hex')}.tmp`);
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, targetPath);
}

function readLocalStudents(): StoredStudent[] {
  try {
    const raw = fs.readFileSync(STUDENTS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalStudents(records: StoredStudent[]): void {
  atomicWriteJson(STUDENTS_FILE, records);
}

function mapRowToStudent(row: SupabaseStudentRow): StoredStudent {
  return {
    id: row.id,
    registrationDate: row.registration_date,
    name: row.name,
    fatherName: row.father_name,
    mobileNo: row.mobile_no,
    email: row.email,
    district: row.district,
    state: row.state,
    pinCode: row.pin_code,
    occupation: row.occupation,
    aadharNo: row.aadhar_no,
    schoolName: row.school_name,
    schoolContactNo: row.school_contact_no,
    schoolDistrict: row.school_district,
    schoolState: row.school_state,
    schoolPinCode: row.school_pin_code,
    schoolFee: Number(row.school_fee),
    aadhaarPhotoFile: row.aadhaar_photo_file,
    feeCardPhotoFile: row.fee_card_photo_file,
    aadhaarPhotoSizeBytes: Number(row.aadhaar_photo_size_bytes),
    feeCardPhotoSizeBytes: Number(row.fee_card_photo_size_bytes),
    feeStatus: row.fee_status === 'paid' ? 'paid' : 'pending',
    paymentMode: row.payment_mode || '',
    paymentDate: row.payment_date || '',
    paymentNote: row.payment_note || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapStudentToRow(student: StoredStudent): SupabaseStudentRow {
  return {
    id: student.id,
    registration_date: student.registrationDate,
    name: student.name,
    father_name: student.fatherName,
    mobile_no: student.mobileNo,
    email: student.email,
    district: student.district,
    state: student.state,
    pin_code: student.pinCode,
    occupation: student.occupation,
    aadhar_no: student.aadharNo,
    school_name: student.schoolName,
    school_contact_no: student.schoolContactNo,
    school_district: student.schoolDistrict,
    school_state: student.schoolState,
    school_pin_code: student.schoolPinCode,
    school_fee: student.schoolFee,
    aadhaar_photo_file: student.aadhaarPhotoFile,
    fee_card_photo_file: student.feeCardPhotoFile,
    aadhaar_photo_size_bytes: student.aadhaarPhotoSizeBytes,
    fee_card_photo_size_bytes: student.feeCardPhotoSizeBytes,
    fee_status: student.feeStatus,
    payment_mode: student.paymentMode,
    payment_date: student.paymentDate,
    payment_note: student.paymentNote,
    created_at: student.createdAt,
    updated_at: student.updatedAt,
  };
}

function contentTypeForExt(ext: string): string {
  const normalized = ext.toLowerCase().replace(/^\./, '');
  if (normalized === 'png') return 'image/png';
  if (normalized === 'webp') return 'image/webp';
  return 'image/jpeg';
}

function resolveSafeUploadPath(filename: string): string | null {
  if (!DOC_FILENAME_REGEX.test(filename)) return null;
  const baseName = path.basename(filename);
  const resolved = path.resolve(UPLOADS_DIR, baseName);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) return null;
  return resolved;
}

async function listAllStudents(): Promise<StoredStudent[]> {
  if (supabase) {
    const { data, error } = await supabase
      .from('students')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return ((data ?? []) as SupabaseStudentRow[]).map(mapRowToStudent);
  }
  return readLocalStudents();
}

async function findStudentById(id: string): Promise<StoredStudent | null> {
  if (supabase) {
    const { data, error } = await supabase
      .from('students')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    return data ? mapRowToStudent(data as SupabaseStudentRow) : null;
  }
  const records = readLocalStudents();
  return records.find((r) => r.id.toUpperCase() === id.toUpperCase()) ?? null;
}

async function insertStudentRecord(record: StoredStudent): Promise<void> {
  if (supabase) {
    const { error } = await supabase.from('students').insert(mapStudentToRow(record));
    if (error) throw error;
    return;
  }
  const records = readLocalStudents();
  records.unshift(record);
  writeLocalStudents(records);
}

async function updateStudentFeeRecord(
  id: string,
  updates: {
    feeStatus: 'pending' | 'paid';
    paymentMode: string;
    paymentDate: string;
    paymentNote: string;
    updatedAt: string;
  },
): Promise<StoredStudent | null> {
  if (supabase) {
    const { data, error } = await supabase
      .from('students')
      .update({
        fee_status: updates.feeStatus,
        payment_mode: updates.paymentMode,
        payment_date: updates.paymentDate,
        payment_note: updates.paymentNote,
        updated_at: updates.updatedAt,
      })
      .eq('id', id)
      .select('*')
      .maybeSingle();
    if (error) throw error;
    return data ? mapRowToStudent(data as SupabaseStudentRow) : null;
  }

  const records = readLocalStudents();
  const index = records.findIndex((r) => r.id.toUpperCase() === id.toUpperCase());
  if (index === -1) return null;
  records[index] = {
    ...records[index],
    ...updates,
  };
  writeLocalStudents(records);
  return records[index];
}

async function deleteStudentById(id: string): Promise<StoredStudent | null> {
  if (supabase) {
    const { data, error } = await supabase
      .from('students')
      .delete()
      .eq('id', id)
      .select('*')
      .maybeSingle();
    if (error) throw error;
    return data ? mapRowToStudent(data as SupabaseStudentRow) : null;
  }

  const records = readLocalStudents();
  const index = records.findIndex((r) => r.id.toUpperCase() === id.toUpperCase());
  if (index === -1) return null;
  const [removed] = records.splice(index, 1);
  writeLocalStudents(records);
  return removed;
}

async function saveDocumentBuffer(filename: string, buffer: Buffer, ext: 'jpg' | 'png' | 'webp'): Promise<void> {
  if (!DOC_FILENAME_REGEX.test(filename)) {
    throw new Error('Invalid generated document filename.');
  }
  if (supabase) {
    const { error } = await supabase.storage
      .from(SUPABASE_BUCKET)
      .upload(filename, buffer, {
        contentType: contentTypeForExt(ext),
        upsert: false,
      });
    if (error) throw error;
    return;
  }
  const safePath = resolveSafeUploadPath(filename);
  if (!safePath) throw new Error('Unable to resolve safe local upload path.');
  fs.writeFileSync(safePath, buffer);
}

async function readDocumentBuffer(filename: string): Promise<{ buffer: Buffer; contentType: string } | null> {
  if (!DOC_FILENAME_REGEX.test(filename)) return null;
  if (supabase) {
    const { data, error } = await supabase.storage.from(SUPABASE_BUCKET).download(filename);
    if (error || !data) return null;
    const buffer = Buffer.from(await data.arrayBuffer());
    return {
      buffer,
      contentType: data.type || contentTypeForExt(path.extname(filename)),
    };
  }
  const safePath = resolveSafeUploadPath(filename);
  if (!safePath || !fs.existsSync(safePath)) return null;
  return {
    buffer: fs.readFileSync(safePath),
    contentType: contentTypeForExt(path.extname(safePath)),
  };
}

async function deleteDocumentFiles(filenames: string[]): Promise<void> {
  const validNames = filenames.filter((f) => DOC_FILENAME_REGEX.test(f));
  if (validNames.length === 0) return;
  if (supabase) {
    await supabase.storage.from(SUPABASE_BUCKET).remove(validNames).catch(() => undefined);
    return;
  }
  for (const name of validNames) {
    const safePath = resolveSafeUploadPath(name);
    if (safePath && fs.existsSync(safePath)) {
      try {
        fs.unlinkSync(safePath);
      } catch {
        // Ignore if file already missing.
      }
    }
  }
}

function getEnvAdminPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

function readAdminCredential(): AdminCredentialFile | null {
  try {
    if (!fs.existsSync(ADMIN_FILE)) return null;
    const raw = fs.readFileSync(ADMIN_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (typeof parsed?.salt === 'string' && typeof parsed?.hash === 'string') {
      return parsed as AdminCredentialFile;
    }
    return null;
  } catch {
    return null;
  }
}

function isAdminConfigured(): boolean {
  return getEnvAdminPasscode().length > 0 || readAdminCredential() !== null;
}

function sha256Buffer(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

function verifyPassword(inputPassword: string): boolean {
  const envPass = getEnvAdminPasscode();
  if (envPass.length > 0) {
    // Configured process.env passcode always overrides any claimed fallback hash.
    return crypto.timingSafeEqual(sha256Buffer(inputPassword), sha256Buffer(envPass));
  }

  const stored = readAdminCredential();
  if (!stored) return false;
  const saltBuf = Buffer.from(stored.salt, 'hex');
  const expectedBuf = Buffer.from(stored.hash, 'hex');
  const derivedBuf = crypto.scryptSync(inputPassword, saltBuf, expectedBuf.length);
  return derivedBuf.length === expectedBuf.length && crypto.timingSafeEqual(derivedBuf, expectedBuf);
}

function createSessionToken(): string {
  const now = Date.now();
  for (const [token, meta] of activeSessions.entries()) {
    if (meta.expiresAt <= now) {
      activeSessions.delete(token);
    }
  }
  const token = crypto.randomBytes(32).toString('hex');
  activeSessions.set(token, {
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  });
  return token;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  const parts = header.split(' ');
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') return null;
  const token = parts[1].trim();
  return token.length > 0 ? token : null;
}

function isValidSession(req: Request): boolean {
  const token = extractBearerToken(req);
  if (!token) return false;
  const entry = activeSessions.get(token);
  if (!entry) return false;
  if (entry.expiresAt <= Date.now()) {
    activeSessions.delete(token);
    return false;
  }
  return true;
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!isValidSession(req)) {
    res.status(401).json({ error: 'Admin sign-in required.' });
    return;
  }
  next();
}

function checkRateLimit(clientKey: string): boolean {
  const now = Date.now();
  const entry = failedAuthAttempts.get(clientKey);
  if (!entry || entry.resetAt <= now) return true;
  return entry.count < 10;
}

function recordFailedAttempt(clientKey: string): void {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const entry = failedAuthAttempts.get(clientKey);
  if (!entry || entry.resetAt <= now) {
    failedAuthAttempts.set(clientKey, { count: 1, resetAt: now + windowMs });
  } else {
    entry.count += 1;
  }
}

function clearFailedAttempts(clientKey: string): void {
  failedAuthAttempts.delete(clientKey);
}

function cleanText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/\s+/g, ' ').slice(0, maxLen);
}

function detectImageExtension(buffer: Buffer): { ext: 'jpg' | 'png' | 'webp'; mime: string } | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

function decodeImageDataUrl(raw: unknown): { buffer: Buffer; ext: 'jpg' | 'png' | 'webp' } | null {
  if (typeof raw !== 'string') return null;
  const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(raw.trim());
  if (!match) return null;
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) return null;
  const detected = detectImageExtension(buffer);
  if (!detected) return null;
  return { buffer, ext: detected.ext };
}

function generateNextId(existing: StoredStudent[]): string {
  const year = new Date().getFullYear();
  const prefix = `VS-${year}-`;
  let maxNum = 0;
  for (const row of existing) {
    if (typeof row.id === 'string' && row.id.startsWith(prefix)) {
      const n = Number.parseInt(row.id.slice(prefix.length), 10);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `${prefix}${String(maxNum + 1).padStart(4, '0')}`;
}

function getStorageMetrics(records: StoredStudent[]) {
  if (USE_SUPABASE) {
    const databaseBytes = Buffer.byteLength(JSON.stringify(records), 'utf8');
    let uploadsBytes = 0;
    for (const r of records) {
      uploadsBytes += (Number(r.aadhaarPhotoSizeBytes) || 0) + (Number(r.feeCardPhotoSizeBytes) || 0);
    }
    const uploadFileCount = records.length * 2;
    return {
      databaseBytes,
      uploadsBytes,
      uploadFileCount,
      totalBytes: databaseBytes + uploadsBytes,
    };
  }

  let databaseBytes = 0;
  try {
    databaseBytes = fs.statSync(STUDENTS_FILE).size;
  } catch {
    databaseBytes = 0;
  }
  let uploadsBytes = 0;
  let uploadFileCount = 0;
  try {
    const entries = fs.readdirSync(UPLOADS_DIR);
    for (const name of entries) {
      const safePath = resolveSafeUploadPath(name);
      if (!safePath) continue;
      const st = fs.statSync(safePath);
      if (st.isFile()) {
        uploadsBytes += st.size;
        uploadFileCount += 1;
      }
    }
  } catch {
    uploadsBytes = 0;
    uploadFileCount = 0;
  }
  return {
    databaseBytes,
    uploadsBytes,
    uploadFileCount,
    totalBytes: databaseBytes + uploadsBytes,
  };
}

function computeStats(records: StoredStudent[]) {
  let paidCount = 0;
  let pendingCount = 0;
  let totalFeeExpected = 0;
  let totalFeeCollected = 0;

  for (const r of records) {
    const fee = Number.isFinite(r.schoolFee) ? r.schoolFee : 0;
    totalFeeExpected += fee;
    if (r.feeStatus === 'paid') {
      paidCount += 1;
      totalFeeCollected += fee;
    } else {
      pendingCount += 1;
    }
  }

  const totalRegistrations = records.length;
  const totalFeePending = Math.max(0, totalFeeExpected - totalFeeCollected);
  const collectionRate = totalFeeExpected > 0 ? Math.round((totalFeeCollected / totalFeeExpected) * 100) : 0;

  return {
    totalRegistrations,
    paidCount,
    pendingCount,
    totalFeeExpected,
    totalFeeCollected,
    totalFeePending,
    collectionRate,
    storage: getStorageMetrics(records),
  };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '6mb' }));

  // Public health check (reports active storage mode without exposing secrets)
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, storage: USE_SUPABASE ? 'supabase' : 'local' });
  });

  // Public student registration submission
  app.post('/api/registrations', async (req, res) => {
    try {
      const body = req.body ?? {};
      const registrationDate = cleanText(body.registrationDate, 20);
      const name = cleanText(body.name, 120);
      const fatherName = cleanText(body.fatherName, 120);
      const mobileNo = String(body.mobileNo ?? '').replace(/\D/g, '');
      const email = cleanText(body.email, 160).toLowerCase();
      const district = cleanText(body.district, 80);
      const state = cleanText(body.state, 80);
      const pinCode = String(body.pinCode ?? '').replace(/\D/g, '');
      const occupation = cleanText(body.occupation, 100);
      const aadharNo = String(body.aadharNo ?? '').replace(/\D/g, '');
      const schoolName = cleanText(body.schoolName, 160);
      const schoolContactNo = String(body.schoolContactNo ?? '').replace(/\D/g, '');
      const schoolDistrict = cleanText(body.schoolDistrict, 80);
      const schoolState = cleanText(body.schoolState, 80);
      const schoolPinCode = String(body.schoolPinCode ?? '').replace(/\D/g, '');
      const schoolFee = Number(body.schoolFee);

      const fieldErrors: Record<string, string> = {};
      if (!/^\d{4}-\d{2}-\d{2}$/.test(registrationDate)) fieldErrors.registrationDate = 'Enter a valid registration date.';
      if (name.length < 2) fieldErrors.name = 'Enter student full name (at least 2 characters).';
      if (fatherName.length < 2) fieldErrors.fatherName = "Enter father's full name.";
      if (!/^\d{10}$/.test(mobileNo)) fieldErrors.mobileNo = 'Enter a valid 10-digit mobile number.';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fieldErrors.email = 'Enter a valid email address.';
      if (district.length < 2) fieldErrors.district = 'Enter district name.';
      if (state.length < 2) fieldErrors.state = 'Select or enter state.';
      if (!/^\d{6}$/.test(pinCode)) fieldErrors.pinCode = 'Enter a valid 6-digit pin code.';
      if (occupation.length < 2) fieldErrors.occupation = 'Enter occupation.';
      if (!/^\d{12}$/.test(aadharNo)) fieldErrors.aadharNo = 'Enter a valid 12-digit Aadhaar number.';
      if (schoolName.length < 2) fieldErrors.schoolName = 'Enter school name.';
      if (!/^\d{10}$/.test(schoolContactNo)) fieldErrors.schoolContactNo = 'Enter a valid 10-digit school contact number.';
      if (schoolDistrict.length < 2) fieldErrors.schoolDistrict = 'Enter school district.';
      if (schoolState.length < 2) fieldErrors.schoolState = 'Select or enter school state.';
      if (!/^\d{6}$/.test(schoolPinCode)) fieldErrors.schoolPinCode = 'Enter a valid 6-digit school pin code.';
      if (!Number.isFinite(schoolFee) || schoolFee <= 0 || schoolFee > 10000000) {
        fieldErrors.schoolFee = 'Enter a valid school fee amount.';
      }

      const aadhaarImg = decodeImageDataUrl(body.aadhaarCardPhoto);
      if (!aadhaarImg) {
        fieldErrors.aadhaarCardPhoto = 'Upload a valid Aadhaar card photo (JPG, PNG, or WebP, max 2 MB).';
      }
      const feeCardImg = decodeImageDataUrl(body.studentFeeCard);
      if (!feeCardImg) {
        fieldErrors.studentFeeCard = 'Upload a valid Student Fee Card image (JPG, PNG, or WebP, max 2 MB).';
      }

      if (Object.keys(fieldErrors).length > 0 || !aadhaarImg || !feeCardImg) {
        res.status(400).json({ error: 'Please check the highlighted form fields.', fieldErrors });
        return;
      }

      const existing = await listAllStudents();
      const id = generateNextId(existing);
      const aadhaarPhotoFile = `${id}-aadhaar.${aadhaarImg.ext}`;
      const feeCardPhotoFile = `${id}-feecard.${feeCardImg.ext}`;

      await saveDocumentBuffer(aadhaarPhotoFile, aadhaarImg.buffer, aadhaarImg.ext);
      try {
        await saveDocumentBuffer(feeCardPhotoFile, feeCardImg.buffer, feeCardImg.ext);
      } catch (err) {
        await deleteDocumentFiles([aadhaarPhotoFile]);
        throw err;
      }

      const nowIso = new Date().toISOString();
      const newRecord: StoredStudent = {
        id,
        registrationDate,
        name,
        fatherName,
        mobileNo,
        email,
        district,
        state,
        pinCode,
        occupation,
        aadharNo,
        schoolName,
        schoolContactNo,
        schoolDistrict,
        schoolState,
        schoolPinCode,
        schoolFee: Math.round(schoolFee * 100) / 100,
        aadhaarPhotoFile,
        feeCardPhotoFile,
        aadhaarPhotoSizeBytes: aadhaarImg.buffer.length,
        feeCardPhotoSizeBytes: feeCardImg.buffer.length,
        feeStatus: 'pending',
        paymentMode: '',
        paymentDate: '',
        paymentNote: '',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      try {
        await insertStudentRecord(newRecord);
      } catch (err) {
        await deleteDocumentFiles([aadhaarPhotoFile, feeCardPhotoFile]);
        throw err;
      }

      res.status(201).json({
        receipt: {
          id: newRecord.id,
          name: newRecord.name,
          schoolName: newRecord.schoolName,
          schoolFee: newRecord.schoolFee,
          registrationDate: newRecord.registrationDate,
          feeStatus: newRecord.feeStatus,
          createdAt: newRecord.createdAt,
        },
      });
    } catch {
      res.status(500).json({ error: 'Unable to save registration right now. Please try again.' });
    }
  });

  // Public student status lookup (requires matching Registration ID + Mobile No; never exposes PII/docs)
  app.post('/api/status-check', async (req, res) => {
    try {
      const registrationId = cleanText(req.body?.registrationId, 32).toUpperCase();
      const mobileNo = String(req.body?.mobileNo ?? '').replace(/\D/g, '');

      if (!/^VS-\d{4}-\d{4,6}$/.test(registrationId) || !/^\d{10}$/.test(mobileNo)) {
        res.status(400).json({ error: 'Enter a valid Registration ID (e.g. VS-2026-0001) and 10-digit mobile number.' });
        return;
      }

      const found = await findStudentById(registrationId);
      if (!found) {
        res.status(404).json({ error: 'No matching registration found. Please verify your Registration ID and mobile number.' });
        return;
      }

      const mobileMatches = crypto.timingSafeEqual(sha256Buffer(found.mobileNo), sha256Buffer(mobileNo));
      if (!mobileMatches) {
        res.status(404).json({ error: 'No matching registration found. Please verify your Registration ID and mobile number.' });
        return;
      }

      res.json({
        result: {
          id: found.id,
          name: found.name,
          schoolName: found.schoolName,
          schoolFee: found.schoolFee,
          registrationDate: found.registrationDate,
          feeStatus: found.feeStatus,
          paymentMode: found.paymentMode,
          paymentDate: found.paymentDate,
          paymentNote: found.paymentNote,
          createdAt: found.createdAt,
        },
      });
    } catch {
      res.status(500).json({ error: 'Unable to check status right now. Please try again.' });
    }
  });

  // Admin auth status
  app.get('/api/admin/status', (req, res) => {
    res.json({
      configured: isAdminConfigured(),
      envManaged: getEnvAdminPasscode().length > 0,
      authenticated: isValidSession(req),
    });
  });

  // One-time first-run admin password setup (disabled when ADMIN_PASSCODE is set or already claimed)
  app.post('/api/admin/setup', (req, res) => {
    const clientKey = req.ip || 'unknown';
    if (!checkRateLimit(clientKey)) {
      res.status(429).json({ error: 'Too many attempts. Please wait 15 minutes and try again.' });
      return;
    }
    if (getEnvAdminPasscode().length > 0) {
      res.status(409).json({ error: 'Admin password is managed by server environment configuration.' });
      return;
    }
    if (readAdminCredential() !== null) {
      res.status(409).json({ error: 'Admin password has already been created. Please sign in.' });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Choose a password between 8 and 128 characters.' });
      return;
    }

    const salt = crypto.randomBytes(16);
    const hash = crypto.scryptSync(password, salt, 64);
    const credential: AdminCredentialFile = {
      salt: salt.toString('hex'),
      hash: hash.toString('hex'),
      createdAt: new Date().toISOString(),
    };
    atomicWriteJson(ADMIN_FILE, credential);
    clearFailedAttempts(clientKey);

    const token = createSessionToken();
    res.status(201).json({ token });
  });

  // Admin sign-in
  app.post('/api/admin/login', (req, res) => {
    const clientKey = req.ip || 'unknown';
    if (!checkRateLimit(clientKey)) {
      res.status(429).json({ error: 'Too many failed attempts. Please wait 15 minutes.' });
      return;
    }
    if (!isAdminConfigured()) {
      res.status(409).json({ error: 'Please create an admin password first.' });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length === 0 || password.length > 128 || !verifyPassword(password)) {
      recordFailedAttempt(clientKey);
      res.status(401).json({ error: 'Incorrect admin password.' });
      return;
    }

    clearFailedAttempts(clientKey);
    const token = createSessionToken();
    res.json({ token });
  });

  // Admin logout
  app.post('/api/admin/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) activeSessions.delete(token);
    res.json({ ok: true });
  });

  // Admin dashboard stats
  app.get('/api/admin/stats', requireAdmin, async (_req, res) => {
    try {
      const records = await listAllStudents();
      res.json(computeStats(records));
    } catch {
      res.status(500).json({ error: 'Unable to load dashboard statistics.' });
    }
  });

  // Admin list registrations with optional search and feeStatus filter
  app.get('/api/admin/registrations', requireAdmin, async (req, res) => {
    try {
      const search = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
      const feeFilter = typeof req.query.status === 'string' ? req.query.status.trim().toLowerCase() : 'all';

      const allRecords = await listAllStudents();
      let records = allRecords;
      if (feeFilter === 'paid' || feeFilter === 'pending') {
        records = records.filter((r) => r.feeStatus === feeFilter);
      }
      if (search.length > 0) {
        records = records.filter((r) => {
          return (
            r.id.toLowerCase().includes(search) ||
            r.name.toLowerCase().includes(search) ||
            r.fatherName.toLowerCase().includes(search) ||
            r.mobileNo.includes(search) ||
            r.email.toLowerCase().includes(search) ||
            r.schoolName.toLowerCase().includes(search) ||
            r.district.toLowerCase().includes(search) ||
            r.state.toLowerCase().includes(search)
          );
        });
      }

      res.json({
        registrations: records,
        stats: computeStats(allRecords),
      });
    } catch {
      res.status(500).json({ error: 'Unable to load student registrations.' });
    }
  });

  // Admin update fee status
  app.patch('/api/admin/registrations/:id/fee', requireAdmin, async (req, res) => {
    try {
      const id = cleanText(req.params.id, 32).toUpperCase();
      if (!/^VS-\d{4}-\d{4,6}$/.test(id)) {
        res.status(400).json({ error: 'Invalid registration ID.' });
        return;
      }

      const feeStatus = req.body?.feeStatus;
      if (feeStatus !== 'paid' && feeStatus !== 'pending') {
        res.status(400).json({ error: 'Fee status must be paid or pending.' });
        return;
      }

      const paymentModeRaw = cleanText(req.body?.paymentMode, 32);
      const paymentMode = feeStatus === 'paid' ? (ALLOWED_PAYMENT_MODES.has(paymentModeRaw) ? paymentModeRaw : '') : '';
      const paymentDateRaw = cleanText(req.body?.paymentDate, 20);
      const paymentDate =
        feeStatus === 'paid'
          ? /^\d{4}-\d{2}-\d{2}$/.test(paymentDateRaw)
            ? paymentDateRaw
            : new Date().toISOString().slice(0, 10)
          : '';
      const paymentNote = feeStatus === 'paid' ? cleanText(req.body?.paymentNote, 200) : '';

      const updated = await updateStudentFeeRecord(id, {
        feeStatus,
        paymentMode,
        paymentDate,
        paymentNote,
        updatedAt: new Date().toISOString(),
      });
      if (!updated) {
        res.status(404).json({ error: 'Student record not found.' });
        return;
      }

      const allRecords = await listAllStudents();
      res.json({
        registration: updated,
        stats: computeStats(allRecords),
      });
    } catch {
      res.status(500).json({ error: 'Unable to update fee status.' });
    }
  });

  // Admin delete registration + uploaded images
  app.delete('/api/admin/registrations/:id', requireAdmin, async (req, res) => {
    try {
      const id = cleanText(req.params.id, 32).toUpperCase();
      if (!/^VS-\d{4}-\d{4,6}$/.test(id)) {
        res.status(400).json({ error: 'Invalid registration ID.' });
        return;
      }

      const removed = await deleteStudentById(id);
      if (!removed) {
        res.status(404).json({ error: 'Student record not found.' });
        return;
      }

      await deleteDocumentFiles([removed.aadhaarPhotoFile, removed.feeCardPhotoFile]);

      const allRecords = await listAllStudents();
      res.json({
        ok: true,
        stats: computeStats(allRecords),
      });
    } catch {
      res.status(500).json({ error: 'Unable to delete student record.' });
    }
  });

  // Admin protected document image endpoint (never exposed publicly)
  app.get('/api/admin/documents/:filename', requireAdmin, async (req, res) => {
    try {
      const filename = String(req.params.filename ?? '');
      const doc = await readDocumentBuffer(filename);
      if (!doc) {
        res.status(404).json({ error: 'Document not found.' });
        return;
      }

      res.setHeader('Content-Type', doc.contentType);
      res.setHeader('Cache-Control', 'private, no-store');
      res.send(doc.buffer);
    } catch {
      res.status(500).json({ error: 'Unable to load document.' });
    }
  });

  // Frontend serving
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api(?:\/|$)).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    const storageLabel = USE_SUPABASE ? 'Supabase (DB + private Storage)' : 'Local data/ folder';
    console.log(`VidyaSetu server running on http://localhost:${PORT} [Storage: ${storageLabel}]`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
