import type { SchoolSettings } from '../types/attendance';

export function getTodayDateStr(): string {
  const now = new Date();
  return formatDateYYYYMMDD(now);
}

export function formatDateYYYYMMDD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentTimeHHMM(): string {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function getCurrentTimeHHMMSS(): string {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  const s = String(now.getSeconds()).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export function getWeekdayName(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', { weekday: 'long' });
}

export function checkIsHoliday(
  dateStr: string,
  settings: SchoolSettings
): { isHoliday: boolean; reason: string } {
  const specific = settings.holidays.find((h) => h.date === dateStr);
  if (specific) {
    return { isHoliday: true, reason: specific.title };
  }
  const weekday = getWeekdayName(dateStr);
  if (settings.weeklyHolidays.includes(weekday)) {
    return { isHoliday: true, reason: weekday };
  }
  return { isHoliday: false, reason: '' };
}

export function getLastNSchoolDays(
  count: number,
  settings: SchoolSettings,
  referenceDateStr: string = getTodayDateStr()
): string[] {
  const [y, m, d] = referenceDateStr.split('-').map(Number);
  const cursor = new Date(y, m - 1, d);
  const result: string[] = [];
  let guard = 0;

  while (result.length < count && guard < 60) {
    const str = formatDateYYYYMMDD(cursor);
    const { isHoliday } = checkIsHoliday(str, settings);
    if (!isHoliday) {
      result.unshift(str);
    }
    cursor.setDate(cursor.getDate() - 1);
    guard++;
  }
  return result;
}

export function getDateRangeDays(fromDate: string, toDate: string): string[] {
  if (!fromDate || !toDate || fromDate > toDate) return [];
  const [fy, fm, fd] = fromDate.split('-').map(Number);
  const [ty, tm, td] = toDate.split('-').map(Number);
  const cursor = new Date(fy, fm - 1, fd);
  const end = new Date(ty, tm - 1, td);
  const days: string[] = [];
  let guard = 0;
  while (cursor <= end && guard < 366) {
    days.push(formatDateYYYYMMDD(cursor));
    cursor.setDate(cursor.getDate() + 1);
    guard++;
  }
  return days;
}
