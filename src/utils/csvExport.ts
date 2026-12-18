import { formatClassDisplay } from '../constants/classes';
import type {
  DailyCheckItemConfig,
  DailyCheckRecord,
  Language,
  Student,
} from '../types/attendance';

function downloadCsvFile(filename: string, headers: string[], rows: string[][]): void {
  const escape = (val: string) => `"${String(val).replace(/"/g, '""')}"`;
  const csvBody = [
    headers.map(escape).join(','),
    ...rows.map((r) => r.map(escape).join(',')),
  ].join('\n');

  const blob = new Blob([`\uFEFF${csvBody}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportDailyChecksToCsv(
  date: string,
  students: Student[],
  recordMap: Map<string, DailyCheckRecord>,
  checkItems: DailyCheckItemConfig[],
  lang: Language
): void {
  const headers = [
    'Date',
    'Student ID',
    'Roll',
    'Name',
    'Class & Section',
    ...checkItems.map((i) => (lang === 'bn' ? i.labelBn : i.labelEn)),
    lang === 'bn' ? 'অন্যান্য' : 'Other / Remarks',
  ];

  const rows = students.map((stu) => {
    const rec = recordMap.get(stu.studentId);
    return [
      date,
      stu.studentId,
      stu.roll,
      stu.name,
      formatClassDisplay(stu.className, stu.section),
      ...checkItems.map((i) => (rec?.checks[i.id] ? 'Checked' : 'Unchecked')),
      rec?.otherNote ?? '',
    ];
  });

  downloadCsvFile(`daily_check_${date}.csv`, headers, rows);
}

export interface FineCsvRow {
  student: Student;
  directAbsent: number;
  penaltyAbsent: number;
  billableAbsent: number;
  grossFine: number;
  waivedAmount: number;
  paidAmount: number;
  dueAmount: number;
  note: string;
}

export function exportFineSheetToCsv(
  monthLabel: string,
  rowsData: FineCsvRow[],
  currencySymbol: string
): void {
  const headers = [
    'Period',
    'Student ID',
    'Roll',
    'Name',
    'Class & Section',
    'Direct Absent (Ab)',
    'Late Penalty (3L=1Ab)',
    'Billable Absent',
    `Total Fine (${currencySymbol})`,
    `Waived (${currencySymbol})`,
    `Paid (${currencySymbol})`,
    `Due Balance (${currencySymbol})`,
    'Note',
  ];

  const rows = rowsData.map((row) => [
    monthLabel,
    row.student.studentId,
    row.student.roll,
    row.student.name,
    formatClassDisplay(row.student.className, row.student.section),
    String(row.directAbsent),
    String(row.penaltyAbsent),
    String(row.billableAbsent),
    String(row.grossFine),
    String(row.waivedAmount),
    String(row.paidAmount),
    String(row.dueAmount),
    row.note,
  ]);

  downloadCsvFile(`fine_taka_${monthLabel}.csv`, headers, rows);
}
