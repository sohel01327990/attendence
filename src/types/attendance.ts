export type Language = 'en' | 'bn';

export type UserRole = 'admin' | 'teacher' | 'student';

export interface AppUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  studentId?: string; // Linked Student ID when role === 'student'
  permissions?: ActiveTab[]; // Explicit clickable module/tab permissions
  createdAt: string;
}

export interface StoredAccount extends AppUser {
  password: string;
}

export interface Student {
  id: string;
  studentId: string; // e.g., STD-2026-001
  name: string;
  fatherName: string;
  roll: string;
  className: string;
  section: string;
  guardianPhone: string;
  guardianWhatsApp?: string;
  dob?: string;
  bloodGroup?: string;
  photoUrl: string;
  active: boolean;
  createdAt: string;
}

export type AttendanceStatus = 'Present' | 'Absent' | 'Late' | 'Leave';

export type ScanMethod = 'QR' | 'Manual' | 'Face';

export interface AttendanceRecord {
  id: string; // Composite key `${date}_${studentId}` to prevent duplicates
  date: string; // YYYY-MM-DD
  studentId: string;
  name: string;
  roll: string;
  className: string;
  section: string;
  status: AttendanceStatus;
  scanTime: string; // HH:mm:ss
  method: ScanMethod;
}

export interface ClassGroupConfig {
  className: string;
  sections: string[];
}

export interface HolidayEntry {
  date: string; // YYYY-MM-DD
  title: string;
}

export interface DailyCheckItemConfig {
  id: string;
  labelEn: string;
  labelBn: string;
  enabled: boolean;
}

export interface DailyCheckRecord {
  id: string; // `${date}_${studentId}`
  date: string; // YYYY-MM-DD
  studentId: string;
  checks: Record<string, boolean>; // itemId -> checked (true) / unchecked (false)
  otherNote: string; // "অন্যান্য" free-text remark by teacher
  createdBy?: string; // Making Teacher (initial creator)
  checkedBy: string; // Last Update Teacher
  updatedAt: string;
}

export type LeaveSubmissionMode = 'form' | 'photo';
export type LeaveApprovalStatus = 'Pending' | 'Approved' | 'Rejected';

export interface LeaveApplication {
  id: string;
  studentId: string;
  studentName: string;
  className: string;
  section: string;
  roll: string;
  mode: LeaveSubmissionMode;
  fromDate: string; // YYYY-MM-DD
  toDate: string; // YYYY-MM-DD
  reasonType: string;
  message: string;
  guardianPhone: string;
  attachmentPhotoUrl?: string;
  status: LeaveApprovalStatus;
  reviewNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface FineAdjustmentRecord {
  studentId: string;
  paidAmount: number;
  waivedAmount: number;
  lastPaymentDate?: string;
  lastReceiptNote?: string;
  updatedAt: string;
}

export interface SchoolSettings {
  schoolName: string;
  schoolNameBn: string;
  schoolAddress: string;
  schoolEmail?: string;
  connectedGmail?: string;
  appTitleEn?: string;
  appTitleBn?: string;
  academicSession?: string;
  schoolLogoUrl?: string;
  loginBackgroundUrl?: string;
  loginOverlayOpacity?: number; // 0..85
  applyBackgroundToApp?: boolean;
  lateThresholdTime: string; // HH:mm e.g. "09:15"
  latePenaltyThreshold?: number; // Default 3 (3 Lates = 1 Absent)
  lowAttendanceThreshold?: number; // Default 75 (%)
  classCatalog?: ClassGroupConfig[];
  weeklyHolidays: string[]; // e.g. ["Friday", "Saturday"]
  holidays: HolidayEntry[];
  // Daily Check, Leave & Fine Taka configurable settings
  dailyCheckEnabled?: boolean;
  dailyCheckItems?: DailyCheckItemConfig[];
  leaveModuleEnabled?: boolean;
  autoMarkLeaveAttendance?: boolean;
  fineModuleEnabled?: boolean;
  finePerAbsentDay?: number; // Default 300 Taka
  includeLatePenaltyInFine?: boolean;
  fineCurrencySymbol?: string; // Default '৳'
}

export type ActiveTab =
  | 'dashboard'
  | 'scanner'
  | 'manual'
  | 'dailyCheck'
  | 'leave'
  | 'fine'
  | 'students'
  | 'reports'
  | 'finalReport'
  | 'settings'
  | 'portal';

export interface FullBackupPayload {
  app: 'smart-school-attendance';
  version: 1;
  exportedAt: string;
  connectedGmail?: string;
  data: {
    settings: SchoolSettings;
    accounts: StoredAccount[];
    students: Student[];
    attendance: AttendanceRecord[];
    dailyChecks: DailyCheckRecord[];
    leaveApplications: LeaveApplication[];
    fineAdjustments: FineAdjustmentRecord[];
  };
}
