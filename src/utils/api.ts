import type {
  AdminAuthStatus,
  AdminStats,
  FeeStatus,
  PaymentMode,
  RegistrationReceipt,
  StatusCheckResult,
  StudentRecord,
  StudentSubmissionPayload,
} from '../types';

export class ApiError extends Error {
  status: number;
  fieldErrors?: Record<string, string>;

  constructor(message: string, status: number, fieldErrors?: Record<string, string>) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

async function parseJsonSafe(res: Response): Promise<Record<string, unknown>> {
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function authHeaders(token: string | null): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function submitRegistration(payload: StudentSubmissionPayload): Promise<RegistrationReceipt> {
  const res = await fetch('/api/registrations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new ApiError(
      typeof data.error === 'string' ? data.error : 'Unable to submit registration.',
      res.status,
      data.fieldErrors as Record<string, string> | undefined,
    );
  }
  return data.receipt as RegistrationReceipt;
}

export async function checkRegistrationStatus(registrationId: string, mobileNo: string): Promise<StatusCheckResult> {
  const res = await fetch('/api/status-check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ registrationId, mobileNo }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new ApiError(
      typeof data.error === 'string' ? data.error : 'No matching registration found.',
      res.status,
    );
  }
  return data.result as StatusCheckResult;
}

export async function fetchAdminStatus(token: string | null): Promise<AdminAuthStatus> {
  const res = await fetch('/api/admin/status', {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new ApiError('Unable to check admin status.', res.status);
  }
  return {
    configured: Boolean(data.configured),
    envManaged: Boolean(data.envManaged),
    authenticated: Boolean(data.authenticated),
  };
}

export async function setupAdminPassword(password: string): Promise<string> {
  const res = await fetch('/api/admin/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || typeof data.token !== 'string') {
    throw new ApiError(
      typeof data.error === 'string' ? data.error : 'Unable to create admin password.',
      res.status,
    );
  }
  return data.token;
}

export async function loginAdmin(password: string): Promise<string> {
  const res = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok || typeof data.token !== 'string') {
    throw new ApiError(
      typeof data.error === 'string' ? data.error : 'Invalid admin password.',
      res.status,
    );
  }
  return data.token;
}

export async function logoutAdmin(token: string | null): Promise<void> {
  await fetch('/api/admin/logout', {
    method: 'POST',
    headers: authHeaders(token),
  }).catch(() => undefined);
}

export async function fetchAdminRegistrations(
  token: string,
  params: { q: string; status: 'all' | FeeStatus },
): Promise<{ registrations: StudentRecord[]; stats: AdminStats }> {
  const query = new URLSearchParams();
  if (params.q.trim()) query.set('q', params.q.trim());
  if (params.status !== 'all') query.set('status', params.status);

  const res = await fetch(`/api/admin/registrations?${query.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new ApiError(
      typeof data.error === 'string' ? data.error : 'Unable to load student registrations.',
      res.status,
    );
  }
  return {
    registrations: Array.isArray(data.registrations) ? (data.registrations as StudentRecord[]) : [],
    stats: data.stats as AdminStats,
  };
}

export async function updateStudentFeeStatus(
  token: string,
  id: string,
  payload: {
    feeStatus: FeeStatus;
    paymentMode: PaymentMode;
    paymentDate: string;
    paymentNote: string;
  },
): Promise<{ registration: StudentRecord; stats: AdminStats }> {
  const res = await fetch(`/api/admin/registrations/${encodeURIComponent(id)}/fee`, {
    method: 'PATCH',
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new ApiError(
      typeof data.error === 'string' ? data.error : 'Unable to update fee status.',
      res.status,
    );
  }
  return {
    registration: data.registration as StudentRecord,
    stats: data.stats as AdminStats,
  };
}

export async function deleteStudentRecord(
  token: string,
  id: string,
): Promise<{ stats: AdminStats }> {
  const res = await fetch(`/api/admin/registrations/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new ApiError(
      typeof data.error === 'string' ? data.error : 'Unable to delete student record.',
      res.status,
    );
  }
  return { stats: data.stats as AdminStats };
}

export async function fetchProtectedDocumentBlobUrl(
  token: string,
  filename: string,
): Promise<string> {
  const res = await fetch(`/api/admin/documents/${encodeURIComponent(filename)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new ApiError('Unable to load document preview.', res.status);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
