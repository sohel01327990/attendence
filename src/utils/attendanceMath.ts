import type { AttendanceRecord, AttendanceStatus } from '../types/attendance';

export const STATUS_SHORT_CODE: Record<AttendanceStatus, string> = {
  Present: 'P',
  Late: 'L',
  Absent: 'Ab',
  Leave: 'AL',
};

export interface StudentAttendanceStats {
  presentCount: number; // P
  lateCount: number; // L
  directAbsentCount: number; // Ab
  leaveCount: number; // AL
  latePenaltyAbsences: number; // Sum of floor(monthlyLates / 3) per YYYY-MM
  effectiveAbsentCount: number; // directAbsentCount + latePenaltyAbsences
  workingDays: number; // presentCount + lateCount + directAbsentCount
  attendancePercent: number; // Adjusted percentage accounting for 3 Lates = 1 Absent
}

/**
 * Computes attendance totals with the monthly late-to-absent rule:
 * Within each calendar month (YYYY-MM), every 3 Lates (L) convert into 1 Absent (Ab):
 *   3 L -> 1 Ab, 6 L -> 2 Ab, 9 L -> 3 Ab, etc.
 */
export function calculateStudentAttendanceStats(
  records: AttendanceRecord[],
  latePenaltyThreshold = 3
): StudentAttendanceStats {
  const safeThreshold =
    latePenaltyThreshold && latePenaltyThreshold > 0 ? latePenaltyThreshold : 3;

  let presentCount = 0;
  let lateCount = 0;
  let directAbsentCount = 0;
  let leaveCount = 0;

  const monthlyLates = new Map<string, number>();

  for (const r of records) {
    if (r.status === 'Present') {
      presentCount += 1;
    } else if (r.status === 'Late') {
      lateCount += 1;
      const monthKey = r.date.slice(0, 7); // YYYY-MM
      monthlyLates.set(monthKey, (monthlyLates.get(monthKey) ?? 0) + 1);
    } else if (r.status === 'Absent') {
      directAbsentCount += 1;
    } else if (r.status === 'Leave') {
      leaveCount += 1;
    }
  }

  let latePenaltyAbsences = 0;
  for (const count of monthlyLates.values()) {
    latePenaltyAbsences += Math.floor(count / safeThreshold);
  }

  const effectiveAbsentCount = directAbsentCount + latePenaltyAbsences;
  const workingDays = presentCount + lateCount + directAbsentCount;
  const effectivePresent = Math.max(0, workingDays - effectiveAbsentCount);
  const attendancePercent =
    workingDays > 0 ? Math.round((effectivePresent / workingDays) * 100) : 0;

  return {
    presentCount,
    lateCount,
    directAbsentCount,
    leaveCount,
    latePenaltyAbsences,
    effectiveAbsentCount,
    workingDays,
    attendancePercent,
  };
}
