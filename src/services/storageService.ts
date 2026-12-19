import { CLASS_CATALOG } from '../constants/classes';
import type {
  AppUser,
  AttendanceRecord,
  AttendanceStatus,
  DailyCheckItemConfig,
  DailyCheckRecord,
  FineAdjustmentRecord,
  FullBackupPayload,
  LeaveApplication,
  LeaveApprovalStatus,
  SchoolSettings,
  StoredAccount,
  Student,
} from '../types/attendance';
import {
  checkIsHoliday,
  getCurrentTimeHHMM,
  getCurrentTimeHHMMSS,
  getTodayDateStr,
} from '../utils/dateUtils';

const KEYS = {
  STUDENTS: 'ssa_students_v1',
  ATTENDANCE: 'ssa_attendance_v1',
  SETTINGS: 'ssa_settings_v1',
  ACCOUNTS: 'ssa_accounts_v1',
  SESSION: 'ssa_session_v1',
  DAILY_CHECKS: 'ssa_daily_checks_v1',
  LEAVE_APPS: 'ssa_leave_apps_v1',
  FINE_ADJ: 'ssa_fine_adj_v1',
} as const;

export const DEFAULT_DAILY_CHECK_ITEMS: DailyCheckItemConfig[] = [
  { id: 'nails', labelEn: 'Nails', labelBn: 'নখ', enabled: true },
  { id: 'hair', labelEn: 'Hair', labelBn: 'চুল', enabled: true },
  { id: 'belt', labelEn: 'Belt', labelBn: 'বেল্ট', enabled: true },
  { id: 'socks', labelEn: 'Socks', labelBn: 'মোজা', enabled: true },
  { id: 'pant', labelEn: 'Pant', labelBn: 'প্যান্ট', enabled: true },
  { id: 'cap', labelEn: 'Cap', labelBn: 'টুপি', enabled: true },
  { id: 'epaulet', labelEn: 'Epaulet', labelBn: 'এফুলেট', enabled: true },
  { id: 'idCard', labelEn: 'ID Card', labelBn: 'আইডি কার্ড', enabled: true },
];

export const DEFAULT_SETTINGS: SchoolSettings = {
  schoolName: 'Dhaka Model High School',
  schoolNameBn: 'ঢাকা মডেল উচ্চ বিদ্যালয়',
  schoolAddress: 'Dhanmondi, Dhaka 1205',
  schoolEmail: 'info@dhakamodel.edu.bd',
  connectedGmail: '',
  appTitleEn: 'Smart School Attendance',
  appTitleBn: 'স্মার্ট স্কুল উপস্থিতি',
  academicSession: '2026',
  schoolLogoUrl: '',
  loginBackgroundUrl: '',
  loginOverlayOpacity: 45,
  applyBackgroundToApp: false,
  lateThresholdTime: '09:15',
  latePenaltyThreshold: 3,
  lowAttendanceThreshold: 75,
  classCatalog: CLASS_CATALOG,
  weeklyHolidays: ['Friday', 'Saturday'],
  holidays: [
    { date: '2026-02-21', title: 'International Mother Language Day' },
    { date: '2026-03-26', title: 'Independence Day' },
    { date: '2026-12-16', title: 'Victory Day' },
  ],
  dailyCheckEnabled: true,
  dailyCheckItems: DEFAULT_DAILY_CHECK_ITEMS,
  leaveModuleEnabled: true,
  autoMarkLeaveAttendance: true,
  fineModuleEnabled: true,
  finePerAbsentDay: 300,
  includeLatePenaltyInFine: true,
  fineCurrencySymbol: '৳',
};

const DEFAULT_ACCOUNTS: StoredAccount[] = [
  {
    id: 'usr-admin-1',
    name: 'Md. Rafiqul Islam',
    email: 'admin@school.edu.bd',
    password: 'password123',
    role: 'admin',
    createdAt: '2026-01-01T08:00:00.000Z',
  },
  {
    id: 'usr-teacher-1',
    name: 'Nasrin Sultana',
    email: 'teacher@school.edu.bd',
    password: 'password123',
    role: 'teacher',
    createdAt: '2026-01-01T08:00:00.000Z',
  },
  {
    id: 'usr-student-1',
    name: 'Tanvir Ahmed',
    email: 'student@school.edu.bd',
    password: 'password123',
    role: 'student',
    studentId: 'STD-2026-001',
    createdAt: '2026-01-01T08:00:00.000Z',
  },
];

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value));
}

export function normalizeSettings(raw?: Partial<SchoolSettings> | null): SchoolSettings {
  if (!raw) return DEFAULT_SETTINGS;
  return {
    ...DEFAULT_SETTINGS,
    ...raw,
    classCatalog:
      raw.classCatalog && raw.classCatalog.length > 0
        ? raw.classCatalog
        : DEFAULT_SETTINGS.classCatalog,
    dailyCheckItems:
      raw.dailyCheckItems && raw.dailyCheckItems.length > 0
        ? raw.dailyCheckItems
        : DEFAULT_DAILY_CHECK_ITEMS,
    finePerAbsentDay:
      typeof raw.finePerAbsentDay === 'number' && raw.finePerAbsentDay >= 0
        ? raw.finePerAbsentDay
        : 300,
  };
}

export function getSettings(): SchoolSettings {
  const stored = readJson<Partial<SchoolSettings> | null>(KEYS.SETTINGS, null);
  if (!stored) {
    writeJson(KEYS.SETTINGS, DEFAULT_SETTINGS);
    return DEFAULT_SETTINGS;
  }
  return normalizeSettings(stored);
}

export function cacheSettings(settings: Partial<SchoolSettings>): SchoolSettings {
  const normalized = normalizeSettings(settings);
  writeJson(KEYS.SETTINGS, normalized);
  return normalized;
}

export function saveSettings(settings: SchoolSettings): SchoolSettings {
  const normalized = normalizeSettings(settings);
  writeJson(KEYS.SETTINGS, normalized);
  return normalized;
}

export function getAccounts(): StoredAccount[] {
  const stored = readJson<StoredAccount[] | null>(KEYS.ACCOUNTS, null);
  if (!stored || stored.length === 0) {
    writeJson(KEYS.ACCOUNTS, DEFAULT_ACCOUNTS);
    return DEFAULT_ACCOUNTS;
  }
  if (!stored.some((a) => a.role === 'student')) {
    const merged = [...stored, DEFAULT_ACCOUNTS[2]];
    writeJson(KEYS.ACCOUNTS, merged);
    return merged;
  }
  return stored;
}

export function cacheAccounts(accounts: StoredAccount[]): void {
  writeJson(KEYS.ACCOUNTS, accounts);
}

export function addAccount(account: Omit<StoredAccount, 'id' | 'createdAt'>): StoredAccount {
  const accounts = getAccounts();
  const cleanEmail = account.email.trim().toLowerCase();
  if (
    cleanEmail &&
    accounts.some((a) => a.email.trim().toLowerCase() === cleanEmail)
  ) {
    throw new Error('An account with this email already exists.');
  }
  const next: StoredAccount = {
    ...account,
    email: account.email.trim(),
    id: `usr-${Date.now()}`,
    createdAt: new Date().toISOString(),
  };
  writeJson(KEYS.ACCOUNTS, [...accounts, next]);
  return next;
}

export function updateAccount(
  id: string,
  patch: Partial<Omit<StoredAccount, 'id' | 'createdAt'>>
): StoredAccount {
  const accounts = getAccounts();
  const idx = accounts.findIndex((a) => a.id === id);
  if (idx === -1) {
    throw new Error('Account not found.');
  }
  const nextEmail = patch.email !== undefined ? patch.email.trim() : accounts[idx].email;
  if (
    nextEmail &&
    accounts.some(
      (a, i) => i !== idx && a.email.trim().toLowerCase() === nextEmail.toLowerCase()
    )
  ) {
    throw new Error('An account with this email already exists.');
  }
  const updated: StoredAccount = {
    ...accounts[idx],
    ...patch,
    email: nextEmail,
  };
  const nextList = [...accounts];
  nextList[idx] = updated;
  writeJson(KEYS.ACCOUNTS, nextList);
  return updated;
}

export function deleteAccount(id: string): void {
  const accounts = getAccounts();
  const filtered = accounts.filter((a) => a.id !== id);
  writeJson(KEYS.ACCOUNTS, filtered);
}

export function authenticateUser(email: string, password: string): AppUser | null {
  const accounts = getAccounts();
  const match = accounts.find(
    (a) =>
      a.email.trim().toLowerCase() === email.trim().toLowerCase() &&
      a.password === password
  );
  if (!match) return null;
  const user: AppUser = {
    id: match.id,
    name: match.name,
    email: match.email,
    role: match.role,
    studentId: match.studentId,
    permissions: match.permissions,
    createdAt: match.createdAt,
  };
  writeJson(KEYS.SESSION, user);
  return user;
}

export function authenticateStudentById(rawStudentId: string): AppUser | null {
  const cleanId = rawStudentId.trim().toUpperCase();
  if (!cleanId) return null;

  const matchedStudent = getStudents().find(
    (s) => s.active && s.studentId.trim().toUpperCase() === cleanId
  );

  const matchedAccount = getAccounts().find(
    (a) =>
      a.role === 'student' &&
      (a.studentId ?? '').trim().toUpperCase() === cleanId
  );

  if (!matchedStudent && !matchedAccount) {
    return null;
  }

  const user: AppUser = {
    id: matchedAccount?.id ?? `stu-${matchedStudent!.id}`,
    name: matchedStudent?.name ?? matchedAccount!.name,
    email: matchedAccount?.email ?? '',
    role: 'student',
    studentId: matchedStudent?.studentId ?? matchedAccount!.studentId,
    permissions: matchedAccount?.permissions ?? ['portal', 'leave'],
    createdAt: matchedStudent?.createdAt ?? matchedAccount!.createdAt,
  };
  writeJson(KEYS.SESSION, user);
  return user;
}

export function getCurrentSessionUser(): AppUser | null {
  return readJson<AppUser | null>(KEYS.SESSION, null);
}

export function clearSessionUser(): void {
  localStorage.removeItem(KEYS.SESSION);
}

export function upsertAdminGmailAccount(
  gmail: string,
  name?: string,
  password?: string
): { accounts: StoredAccount[]; updatedAccount: StoredAccount } {
  const normalizedEmail = gmail.trim().toLowerCase();
  const accounts = getAccounts();
  const existingByEmail = accounts.find(
    (a) => a.email.trim().toLowerCase() === normalizedEmail
  );

  if (existingByEmail) {
    const updatedAcc: StoredAccount = {
      ...existingByEmail,
      name: name?.trim() || existingByEmail.name,
      password: password && password.length >= 6 ? password : existingByEmail.password,
      role: 'admin',
    };
    const next = accounts.map((a) => (a.id === updatedAcc.id ? updatedAcc : a));
    writeJson(KEYS.ACCOUNTS, next);
    return { accounts: next, updatedAccount: updatedAcc };
  }

  // Replace default primary admin email or add a new admin account
  const primaryAdmin = accounts.find((a) => a.id === 'usr-admin-1');
  if (primaryAdmin) {
    const updatedAcc: StoredAccount = {
      ...primaryAdmin,
      email: normalizedEmail,
      name: name?.trim() || primaryAdmin.name,
      password: password && password.length >= 6 ? password : primaryAdmin.password,
    };
    const next = accounts.map((a) => (a.id === primaryAdmin.id ? updatedAcc : a));
    writeJson(KEYS.ACCOUNTS, next);
    return { accounts: next, updatedAccount: updatedAcc };
  }

  const created: StoredAccount = {
    id: `usr-admin-${Date.now()}`,
    name: name?.trim() || 'School Admin',
    email: normalizedEmail,
    password: password && password.length >= 6 ? password : 'password123',
    role: 'admin',
    createdAt: new Date().toISOString(),
  };
  const next = [...accounts, created];
  writeJson(KEYS.ACCOUNTS, next);
  return { accounts: next, updatedAccount: created };
}

export function getStudents(): Student[] {
  return readJson<Student[]>(KEYS.STUDENTS, []);
}

export function cacheStudents(students: Student[]): void {
  writeJson(KEYS.STUDENTS, students);
}

export function saveStudent(studentInput: Omit<Student, 'id' | 'createdAt'>, existingId?: string): Student {
  const students = getStudents();
  const normalizedCode = studentInput.studentId.trim().toUpperCase();

  const duplicate = students.find(
    (s) => s.studentId.toUpperCase() === normalizedCode && s.id !== existingId
  );
  if (duplicate) {
    throw new Error('DUPLICATE_STUDENT_ID');
  }

  if (existingId) {
    const updated = students.map((s) =>
      s.id === existingId
        ? {
            ...s,
            ...studentInput,
            studentId: normalizedCode,
          }
        : s
    );
    writeJson(KEYS.STUDENTS, updated);
    return updated.find((s) => s.id === existingId)!;
  }

  const created: Student = {
    ...studentInput,
    studentId: normalizedCode,
    id: `stu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
  };
  writeJson(KEYS.STUDENTS, [...students, created]);
  return created;
}

export function deleteStudent(id: string): { deletedAttendanceIds: string[] } {
  const students = getStudents();
  const target = students.find((s) => s.id === id);
  writeJson(
    KEYS.STUDENTS,
    students.filter((s) => s.id !== id)
  );
  let deletedAttendanceIds: string[] = [];
  if (target) {
    const logs = getAttendanceRecords();
    deletedAttendanceIds = logs
      .filter((l) => l.studentId === target.studentId)
      .map((l) => l.id);
    writeJson(
      KEYS.ATTENDANCE,
      logs.filter((l) => l.studentId !== target.studentId)
    );
  }
  return { deletedAttendanceIds };
}

export function getAttendanceRecords(): AttendanceRecord[] {
  return readJson<AttendanceRecord[]>(KEYS.ATTENDANCE, []);
}

export function cacheAttendance(records: AttendanceRecord[]): void {
  writeJson(KEYS.ATTENDANCE, records);
}

export interface QRScanResult {
  outcome: 'success' | 'duplicate' | 'not_found';
  student?: Student;
  record?: AttendanceRecord;
  scannedCode: string;
}

function extractStudentCode(rawCode: string): string {
  const trimmed = rawCode.trim();
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const url = new URL(trimmed);
      const param = url.searchParams.get('scan');
      if (param) return param.trim().toUpperCase();
    }
  } catch {
    // Not a URL, fall back to raw string
  }
  return trimmed.toUpperCase();
}

export function processQRScan(rawCode: string): QRScanResult {
  const scannedCode = extractStudentCode(rawCode);
  const students = getStudents();
  const student = students.find((s) => s.studentId.toUpperCase() === scannedCode && s.active);

  if (!student) {
    return { outcome: 'not_found', scannedCode };
  }

  const today = getTodayDateStr();
  const records = getAttendanceRecords();
  const compositeId = `${today}_${student.studentId}`;
  const existing = records.find((r) => r.id === compositeId || (r.date === today && r.studentId === student.studentId));

  if (existing && (existing.status === 'Present' || existing.status === 'Late')) {
    return {
      outcome: 'duplicate',
      student,
      record: existing,
      scannedCode,
    };
  }

  const settings = getSettings();
  const currentHHMM = getCurrentTimeHHMM();
  const scanTime = getCurrentTimeHHMMSS();
  const status: AttendanceStatus = currentHHMM <= settings.lateThresholdTime ? 'Present' : 'Late';

  const newRecord: AttendanceRecord = {
    id: compositeId,
    date: today,
    studentId: student.studentId,
    name: student.name,
    roll: student.roll,
    className: student.className,
    section: student.section,
    status,
    scanTime,
    method: 'QR',
  };

  const filtered = records.filter((r) => r.id !== compositeId);
  writeJson(KEYS.ATTENDANCE, [newRecord, ...filtered]);

  return {
    outcome: 'success',
    student,
    record: newRecord,
    scannedCode,
  };
}

export function processFaceScan(studentId: string): QRScanResult {
  const normalizedCode = studentId.trim().toUpperCase();
  const students = getStudents();
  const student = students.find(
    (s) => s.studentId.toUpperCase() === normalizedCode && s.active
  );

  if (!student) {
    return { outcome: 'not_found', scannedCode: normalizedCode };
  }

  const today = getTodayDateStr();
  const records = getAttendanceRecords();
  const compositeId = `${today}_${student.studentId}`;
  const existing = records.find(
    (r) => r.id === compositeId || (r.date === today && r.studentId === student.studentId)
  );

  if (existing && (existing.status === 'Present' || existing.status === 'Late')) {
    return {
      outcome: 'duplicate',
      student,
      record: existing,
      scannedCode: normalizedCode,
    };
  }

  const settings = getSettings();
  const currentHHMM = getCurrentTimeHHMM();
  const scanTime = getCurrentTimeHHMMSS();
  const status: AttendanceStatus =
    currentHHMM <= settings.lateThresholdTime ? 'Present' : 'Late';

  const newRecord: AttendanceRecord = {
    id: compositeId,
    date: today,
    studentId: student.studentId,
    name: student.name,
    roll: student.roll,
    className: student.className,
    section: student.section,
    status,
    scanTime,
    method: 'Face',
  };

  const filtered = records.filter((r) => r.id !== compositeId);
  writeJson(KEYS.ATTENDANCE, [newRecord, ...filtered]);

  return {
    outcome: 'success',
    student,
    record: newRecord,
    scannedCode: normalizedCode,
  };
}

export function upsertManualAttendance(
  date: string,
  student: Student,
  status: AttendanceStatus
): AttendanceRecord {
  const records = getAttendanceRecords();
  const compositeId = `${date}_${student.studentId}`;
  const record: AttendanceRecord = {
    id: compositeId,
    date,
    studentId: student.studentId,
    name: student.name,
    roll: student.roll,
    className: student.className,
    section: student.section,
    status,
    scanTime: getCurrentTimeHHMMSS(),
    method: 'Manual',
  };

  const filtered = records.filter((r) => r.id !== compositeId);
  writeJson(KEYS.ATTENDANCE, [record, ...filtered]);
  return record;
}

export function markAllVisiblePresent(
  date: string,
  visibleStudents: Student[]
): { all: AttendanceRecord[]; updated: AttendanceRecord[] } {
  const records = getAttendanceRecords();
  const map = new Map(records.map((r) => [r.id, r]));
  const time = getCurrentTimeHHMMSS();
  const updated: AttendanceRecord[] = [];

  for (const stu of visibleStudents) {
    const id = `${date}_${stu.studentId}`;
    const rec: AttendanceRecord = {
      id,
      date,
      studentId: stu.studentId,
      name: stu.name,
      roll: stu.roll,
      className: stu.className,
      section: stu.section,
      status: 'Present',
      scanTime: time,
      method: 'Manual',
    };
    map.set(id, rec);
    updated.push(rec);
  }
  const all = Array.from(map.values());
  writeJson(KEYS.ATTENDANCE, all);
  return { all, updated };
}

export function finalizeRemainingAbsent(date: string): {
  blockedByHoliday: boolean;
  holidayReason: string;
  markedCount: number;
  additions: AttendanceRecord[];
} {
  const settings = getSettings();
  const { isHoliday, reason } = checkIsHoliday(date, settings);
  if (isHoliday) {
    return { blockedByHoliday: true, holidayReason: reason, markedCount: 0, additions: [] };
  }

  const students = getStudents().filter((s) => s.active);
  const records = getAttendanceRecords();
  const existingKeys = new Set(
    records.filter((r) => r.date === date).map((r) => r.studentId)
  );

  const time = getCurrentTimeHHMMSS();
  const additions: AttendanceRecord[] = [];

  for (const stu of students) {
    if (!existingKeys.has(stu.studentId)) {
      additions.push({
        id: `${date}_${stu.studentId}`,
        date,
        studentId: stu.studentId,
        name: stu.name,
        roll: stu.roll,
        className: stu.className,
        section: stu.section,
        status: 'Absent',
        scanTime: time,
        method: 'Manual',
      });
    }
  }

  if (additions.length > 0) {
    writeJson(KEYS.ATTENDANCE, [...additions, ...records]);
  }

  return {
    blockedByHoliday: false,
    holidayReason: '',
    markedCount: additions.length,
    additions,
  };
}

export function clearAllAttendance(): void {
  writeJson(KEYS.ATTENDANCE, []);
}

export function clearAllRecords(): void {
  writeJson(KEYS.STUDENTS, []);
  writeJson(KEYS.ATTENDANCE, []);
  writeJson(KEYS.DAILY_CHECKS, []);
  writeJson(KEYS.LEAVE_APPS, []);
  writeJson(KEYS.FINE_ADJ, []);
}

// ---------- DAILY CHECK ----------

export function getDailyChecks(): DailyCheckRecord[] {
  return readJson<DailyCheckRecord[]>(KEYS.DAILY_CHECKS, []);
}

export function cacheDailyChecks(records: DailyCheckRecord[]): void {
  writeJson(KEYS.DAILY_CHECKS, records);
}

export function upsertDailyCheck(
  date: string,
  studentId: string,
  checks: Record<string, boolean>,
  otherNote: string,
  checkedBy: string
): DailyCheckRecord {
  const list = getDailyChecks();
  const compositeId = `${date}_${studentId}`;
  const existing = list.find((r) => r.id === compositeId);
  const record: DailyCheckRecord = {
    id: compositeId,
    date,
    studentId,
    checks,
    otherNote,
    createdBy: existing?.createdBy || checkedBy,
    checkedBy,
    updatedAt: new Date().toISOString(),
  };
  const filtered = list.filter((r) => r.id !== compositeId);
  writeJson(KEYS.DAILY_CHECKS, [record, ...filtered]);
  return record;
}

export function markVisibleDailyCheckAllOk(
  date: string,
  visibleStudents: Student[],
  enabledItemIds: string[],
  checkedBy: string
): { all: DailyCheckRecord[]; updated: DailyCheckRecord[] } {
  const list = getDailyChecks();
  const map = new Map(list.map((r) => [r.id, r]));
  const nowIso = new Date().toISOString();
  const updated: DailyCheckRecord[] = [];

  for (const stu of visibleStudents) {
    const id = `${date}_${stu.studentId}`;
    const existing = map.get(id);
    const allChecked: Record<string, boolean> = {};
    for (const itemId of enabledItemIds) {
      allChecked[itemId] = true;
    }
    const rec: DailyCheckRecord = {
      id,
      date,
      studentId: stu.studentId,
      checks: allChecked,
      otherNote: existing?.otherNote ?? '',
      createdBy: existing?.createdBy || checkedBy,
      checkedBy,
      updatedAt: nowIso,
    };
    map.set(id, rec);
    updated.push(rec);
  }
  const all = Array.from(map.values());
  writeJson(KEYS.DAILY_CHECKS, all);
  return { all, updated };
}

// ---------- LEAVE APPLICATIONS ----------

export function getLeaveApplications(): LeaveApplication[] {
  return readJson<LeaveApplication[]>(KEYS.LEAVE_APPS, []);
}

export function cacheLeaveApplications(apps: LeaveApplication[]): void {
  writeJson(KEYS.LEAVE_APPS, apps);
}

export function submitLeaveApplication(
  input: Omit<LeaveApplication, 'id' | 'status' | 'createdAt'>
): LeaveApplication {
  const list = getLeaveApplications();
  const created: LeaveApplication = {
    ...input,
    id: `leave-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    status: 'Pending',
    createdAt: new Date().toISOString(),
  };
  writeJson(KEYS.LEAVE_APPS, [created, ...list]);
  return created;
}

export function deleteLeaveApplication(id: string): LeaveApplication[] {
  const next = getLeaveApplications().filter((app) => app.id !== id);
  writeJson(KEYS.LEAVE_APPS, next);
  return next;
}

function enumerateDateRange(fromDate: string, toDate: string): string[] {
  if (!fromDate) return [];
  const start = new Date(`${fromDate}T00:00:00`);
  const end = new Date(`${toDate || fromDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return [];
  const dates: string[] = [];
  const cursor = new Date(start);
  let guard = 0;
  while (cursor <= end && guard < 60) {
    const y = cursor.getFullYear();
    const m = String(cursor.getMonth() + 1).padStart(2, '0');
    const d = String(cursor.getDate()).padStart(2, '0');
    dates.push(`${y}-${m}-${d}`);
    cursor.setDate(cursor.getDate() + 1);
    guard += 1;
  }
  return dates;
}

export function reviewLeaveApplication(
  id: string,
  status: LeaveApprovalStatus,
  reviewedBy: string,
  reviewNote = ''
): {
  applications: LeaveApplication[];
  attendanceUpdated: boolean;
  updatedApp: LeaveApplication | null;
  newAttendanceRecords: AttendanceRecord[];
} {
  const list = getLeaveApplications();
  let targetApp: LeaveApplication | null = null;

  const updated = list.map((app) => {
    if (app.id !== id) return app;
    targetApp = {
      ...app,
      status,
      reviewedBy,
      reviewNote: reviewNote.trim(),
      reviewedAt: new Date().toISOString(),
    };
    return targetApp;
  });

  writeJson(KEYS.LEAVE_APPS, updated);

  let attendanceUpdated = false;
  const newAttendanceRecords: AttendanceRecord[] = [];
  const settings = getSettings();
  if (
    targetApp &&
    status === 'Approved' &&
    settings.autoMarkLeaveAttendance !== false
  ) {
    const appObj: LeaveApplication = targetApp;
    const students = getStudents();
    const stu = students.find((s) => s.studentId === appObj.studentId);
    const dates = enumerateDateRange(appObj.fromDate, appObj.toDate);
    const records = getAttendanceRecords();
    const map = new Map(records.map((r) => [r.id, r]));
    const time = getCurrentTimeHHMMSS();

    for (const d of dates) {
      const { isHoliday } = checkIsHoliday(d, settings);
      if (isHoliday) continue;
      const compId = `${d}_${appObj.studentId}`;
      const rec: AttendanceRecord = {
        id: compId,
        date: d,
        studentId: appObj.studentId,
        name: stu?.name ?? appObj.studentName,
        roll: stu?.roll ?? appObj.roll,
        className: stu?.className ?? appObj.className,
        section: stu?.section ?? appObj.section,
        status: 'Leave',
        scanTime: time,
        method: 'Manual',
      };
      map.set(compId, rec);
      newAttendanceRecords.push(rec);
      attendanceUpdated = true;
    }

    if (attendanceUpdated) {
      writeJson(KEYS.ATTENDANCE, Array.from(map.values()));
    }
  }

  return {
    applications: updated,
    attendanceUpdated,
    updatedApp: targetApp,
    newAttendanceRecords,
  };
}

// ---------- FINE TAKA ----------

export function getFineAdjustments(): FineAdjustmentRecord[] {
  return readJson<FineAdjustmentRecord[]>(KEYS.FINE_ADJ, []);
}

export function cacheFineAdjustments(list: FineAdjustmentRecord[]): void {
  writeJson(KEYS.FINE_ADJ, list);
}

export function upsertFineAdjustment(
  studentId: string,
  addPaidAmount: number,
  addWaivedAmount: number,
  note = ''
): { all: FineAdjustmentRecord[]; updatedRecord: FineAdjustmentRecord } {
  const list = getFineAdjustments();
  const existing = list.find((r) => r.studentId === studentId);
  const nextPaid = Math.max(0, (existing?.paidAmount ?? 0) + addPaidAmount);
  const nextWaived = Math.max(0, (existing?.waivedAmount ?? 0) + addWaivedAmount);

  const nextRec: FineAdjustmentRecord = {
    studentId,
    paidAmount: nextPaid,
    waivedAmount: nextWaived,
    lastPaymentDate: addPaidAmount > 0 ? getTodayDateStr() : existing?.lastPaymentDate,
    lastReceiptNote: note.trim() || existing?.lastReceiptNote,
    updatedAt: new Date().toISOString(),
  };

  const filtered = list.filter((r) => r.studentId !== studentId);
  const updated = [nextRec, ...filtered];
  writeJson(KEYS.FINE_ADJ, updated);
  return { all: updated, updatedRecord: nextRec };
}

export function clearAllFineAdjustments(): void {
  writeJson(KEYS.FINE_ADJ, []);
}

// ---------- FULL BACKUP & RESTORE ----------

export function createFullBackupPayload(): FullBackupPayload {
  const settings = getSettings();
  return {
    app: 'smart-school-attendance',
    version: 1,
    exportedAt: new Date().toISOString(),
    connectedGmail: settings.connectedGmail || settings.schoolEmail || undefined,
    data: {
      settings,
      accounts: getAccounts(),
      students: getStudents(),
      attendance: getAttendanceRecords(),
      dailyChecks: getDailyChecks(),
      leaveApplications: getLeaveApplications(),
      fineAdjustments: getFineAdjustments(),
    },
  };
}

export function parseBackupJson(rawText: string): FullBackupPayload {
  const parsed = JSON.parse(rawText) as Partial<FullBackupPayload>;
  if (!parsed || typeof parsed !== 'object' || !parsed.data || typeof parsed.data !== 'object') {
    throw new Error('INVALID_BACKUP_FORMAT');
  }
  const d = parsed.data;
  if (!Array.isArray(d.students) || !Array.isArray(d.attendance)) {
    throw new Error('INVALID_BACKUP_FORMAT');
  }

  return {
    app: 'smart-school-attendance',
    version: 1,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
    connectedGmail: typeof parsed.connectedGmail === 'string' ? parsed.connectedGmail : undefined,
    data: {
      settings: normalizeSettings(d.settings),
      accounts: Array.isArray(d.accounts) && d.accounts.length > 0 ? d.accounts : getAccounts(),
      students: d.students,
      attendance: d.attendance,
      dailyChecks: Array.isArray(d.dailyChecks) ? d.dailyChecks : [],
      leaveApplications: Array.isArray(d.leaveApplications) ? d.leaveApplications : [],
      fineAdjustments: Array.isArray(d.fineAdjustments) ? d.fineAdjustments : [],
    },
  };
}

export function applyBackupPayload(payload: FullBackupPayload): FullBackupPayload['data'] {
  const normalizedSettings = normalizeSettings(payload.data.settings);
  const accounts =
    payload.data.accounts.length > 0 ? payload.data.accounts : getAccounts();

  writeJson(KEYS.SETTINGS, normalizedSettings);
  writeJson(KEYS.ACCOUNTS, accounts);
  writeJson(KEYS.STUDENTS, payload.data.students);
  writeJson(KEYS.ATTENDANCE, payload.data.attendance);
  writeJson(KEYS.DAILY_CHECKS, payload.data.dailyChecks);
  writeJson(KEYS.LEAVE_APPS, payload.data.leaveApplications);
  writeJson(KEYS.FINE_ADJ, payload.data.fineAdjustments);

  return {
    settings: normalizedSettings,
    accounts,
    students: payload.data.students,
    attendance: payload.data.attendance,
    dailyChecks: payload.data.dailyChecks,
    leaveApplications: payload.data.leaveApplications,
    fineAdjustments: payload.data.fineAdjustments,
  };
}

export function resetFactoryAll(): SchoolSettings {
  clearAllRecords();
  writeJson(KEYS.SETTINGS, DEFAULT_SETTINGS);
  return DEFAULT_SETTINGS;
}

