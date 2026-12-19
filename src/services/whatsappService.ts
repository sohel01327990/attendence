import { formatClassDisplay } from '../constants/classes';
import type {
  AttendanceRecord,
  AttendanceStatus,
  Language,
  SchoolSettings,
  Student,
} from '../types/attendance';

const STATUS_LABEL_BN: Record<AttendanceStatus, string> = {
  Present: 'উপস্থিত (Present)',
  Late: 'বিলম্বে উপস্থিত (Late)',
  Absent: 'অনুপস্থিত (Absent)',
  Leave: 'অনুমোদিত ছুটি (Leave)',
};

const STATUS_LABEL_EN: Record<AttendanceStatus, string> = {
  Present: 'Present',
  Late: 'Late',
  Absent: 'Absent',
  Leave: 'Approved Leave',
};

/**
 * Normalize phone numbers into digits suitable for https://wa.me/<number>.
 * Automatically adds Bangladesh country code (88) for local 01XXXXXXXXX numbers.
 */
export function normalizeWhatsAppNumber(phone?: string): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, '');
  if (!digits) return null;

  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }

  if (digits.length === 11 && digits.startsWith('01')) {
    digits = `88${digits}`;
  } else if (digits.length === 10 && digits.startsWith('1')) {
    digits = `880${digits}`;
  }

  if (digits.length < 10 || digits.length > 15) {
    return null;
  }

  return digits;
}

/**
 * Return the student's explicit WhatsApp number if saved, otherwise fall back to Guardian Phone.
 */
export function getStudentWhatsAppNumber(
  student?: Pick<Student, 'guardianWhatsApp' | 'guardianPhone'> | null
): string {
  if (!student) return '';
  return student.guardianWhatsApp?.trim() || student.guardianPhone?.trim() || '';
}

export interface AttendanceMessageParams {
  lang: Language;
  settings: SchoolSettings;
  studentName: string;
  studentId: string;
  className: string;
  section: string;
  roll: string;
  status: AttendanceStatus;
  date: string;
  scanTime?: string;
}

export function buildAttendanceWhatsAppMessage(
  params: AttendanceMessageParams
): string {
  const {
    lang,
    settings,
    studentName,
    studentId,
    className,
    section,
    roll,
    status,
    date,
    scanTime,
  } = params;

  const schoolName =
    lang === 'bn'
      ? settings.schoolNameBn || settings.schoolName
      : settings.schoolName || settings.schoolNameBn;
  const classLabel = formatClassDisplay(className, section);

  if (lang === 'bn') {
    const lines = [
      `আসসালামু আলাইকুম,`,
      `${schoolName} থেকে জানানো যাচ্ছে যে আপনার সন্তান:`,
      ``,
      `নাম: ${studentName}`,
      `আইডি: ${studentId}`,
      `শ্রেণি ও শাখা: ${classLabel} | রোল: ${roll}`,
      `তারিখ: ${date}`,
      ...(scanTime ? [`সময়: ${scanTime}`] : []),
      `হাজিরার অবস্থা: ${STATUS_LABEL_BN[status]}`,
      ``,
      `ধন্যবাদান্তে,`,
      `${schoolName}`,
    ];
    return lines.join('\n');
  }

  const lines = [
    `Hello Guardian,`,
    `Attendance update from ${schoolName}:`,
    ``,
    `Student: ${studentName}`,
    `ID: ${studentId}`,
    `Class: ${classLabel} | Roll: ${roll}`,
    `Date: ${date}`,
    ...(scanTime ? [`Time: ${scanTime}`] : []),
    `Status: ${STATUS_LABEL_EN[status]}`,
    ``,
    `Thank you,`,
    `${schoolName}`,
  ];
  return lines.join('\n');
}

export function buildWhatsAppUrl(
  phone: string | undefined,
  message?: string
): string | null {
  const normalized = normalizeWhatsAppNumber(phone);
  if (!normalized) return null;
  if (!message) {
    return `https://wa.me/${normalized}`;
  }
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export function buildAttendanceWhatsAppUrl(
  student: Pick<Student, 'guardianWhatsApp' | 'guardianPhone' | 'name' | 'studentId' | 'className' | 'section' | 'roll'> | undefined,
  record: Pick<AttendanceRecord, 'status' | 'date' | 'scanTime' | 'name' | 'studentId' | 'className' | 'section' | 'roll'>,
  settings: SchoolSettings,
  lang: Language
): string | null {
  const phone = getStudentWhatsAppNumber(student);
  if (!phone) return null;
  const message = buildAttendanceWhatsAppMessage({
    lang,
    settings,
    studentName: student?.name || record.name,
    studentId: student?.studentId || record.studentId,
    className: student?.className || record.className,
    section: student?.section || record.section,
    roll: student?.roll || record.roll,
    status: record.status,
    date: record.date,
    scanTime: record.scanTime,
  });
  return buildWhatsAppUrl(phone, message);
}
