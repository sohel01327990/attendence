import { useMemo, useRef, useState } from 'react';
import { Clock, Download, MessageCircle, Printer } from 'lucide-react';
import { SCHOOL_CREST_URL } from '../constants/assets';
import {
  formatClassDisplay,
  getEffectiveCatalog,
} from '../constants/classes';
import { useApp } from '../contexts/AppContext';
import { buildAttendanceWhatsAppUrl } from '../services/whatsappService';
import type { AttendanceStatus, ClassGroupConfig } from '../types/attendance';
import {
  calculateStudentAttendanceStats,
  STATUS_SHORT_CODE,
} from '../utils/attendanceMath';
import { checkIsHoliday, getTodayDateStr } from '../utils/dateUtils';
import { StatusBadge } from './StatusBadge';

type ReportStatusFilter = 'ALL' | AttendanceStatus | 'ALWAYS_PRESENT';
type MonthlyViewMode = 'sheet' | 'summary' | 'logs';

function getClassOrderRank(
  className: string,
  section: string,
  catalog: ClassGroupConfig[]
): number {
  const cIdx = catalog.findIndex((c) => c.className === className);
  if (cIdx === -1) return 10000;
  const sIdx = catalog[cIdx].sections.indexOf(section);
  return cIdx * 100 + (sIdx === -1 ? 99 : sIdx);
}

const CELL_CODE_STYLES: Record<AttendanceStatus, string> = {
  Present: 'text-emerald-700 bg-emerald-50/70 font-semibold',
  Late: 'text-amber-700 bg-amber-50/70 font-semibold',
  Absent: 'text-red-700 bg-red-50/70 font-semibold',
  Leave: 'text-sky-700 bg-sky-50/70 font-semibold',
};

export function ReportsView() {
  const { t, lang, students, attendance, settings, requestPrint } = useApp();
  const printAreaRef = useRef<HTMLDivElement | null>(null);

  const today = getTodayDateStr();
  const [selectedMonth, setSelectedMonth] = useState(() => today.slice(0, 7)); // YYYY-MM
  const [classFilter, setClassFilter] = useState('ALL');
  const [sectionFilter, setSectionFilter] = useState('ALL');
  const [studentFilter, setStudentFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<ReportStatusFilter>('ALL');
  const [viewMode, setViewMode] = useState<MonthlyViewMode>('sheet');

  const schoolDisplayName =
    lang === 'bn' ? settings.schoolNameBn : settings.schoolName;
  const logoSrc = settings.schoolLogoUrl || SCHOOL_CREST_URL;
  const latePenaltyThreshold = settings.latePenaltyThreshold ?? 3;
  const lowAttendanceThreshold = settings.lowAttendanceThreshold ?? 75;
  const effectiveCatalog = useMemo(
    () => getEffectiveCatalog(settings.classCatalog),
    [settings.classCatalog]
  );
  const studentMap = useMemo(
    () => new Map(students.map((s) => [s.studentId, s])),
    [students]
  );

  const classes = useMemo(() => {
    const set = new Set([
      ...effectiveCatalog.map((c) => c.className),
      ...students.map((s) => s.className),
    ]);
    return Array.from(set);
  }, [effectiveCatalog, students]);

  const sections = useMemo(() => {
    const set = new Set([
      ...effectiveCatalog.flatMap((c) => c.sections),
      ...students.map((s) => s.section),
    ]);
    return Array.from(set);
  }, [effectiveCatalog, students]);

  // All calendar days in the selected month (e.g., 1..31)
  const monthDays = useMemo(() => {
    const [yStr, mStr] = selectedMonth.split('-');
    const year = Number(yStr);
    const month = Number(mStr);
    if (!year || !month) return [];
    const totalDays = new Date(year, month, 0).getDate();
    return Array.from({ length: totalDays }, (_, idx) => {
      const dayNum = idx + 1;
      const dayLabel = String(dayNum).padStart(2, '0');
      const dateStr = `${selectedMonth}-${dayLabel}`;
      const holiday = checkIsHoliday(dateStr, settings);
      return {
        dayNum,
        dayLabel,
        dateStr,
        isHoliday: holiday.isHoliday,
        holidayReason: holiday.reason,
      };
    });
  }, [selectedMonth, settings]);

  // Attendance logs strictly for the selected 1-month period
  const monthScopedLogs = useMemo(() => {
    return attendance
      .filter((r) => {
        if (!r.date.startsWith(selectedMonth)) return false;
        if (classFilter !== 'ALL' && r.className !== classFilter) return false;
        if (sectionFilter !== 'ALL' && r.section !== sectionFilter) return false;
        if (studentFilter !== 'ALL' && r.studentId !== studentFilter) return false;
        return true;
      })
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) || b.scanTime.localeCompare(a.scanTime)
      );
  }, [attendance, selectedMonth, classFilter, sectionFilter, studentFilter]);

  const recordLookup = useMemo(() => {
    const map = new Map<string, AttendanceStatus>();
    for (const r of monthScopedLogs) {
      map.set(`${r.date}_${r.studentId}`, r.status);
    }
    return map;
  }, [monthScopedLogs]);

  const allStudentSummaryRows = useMemo(() => {
    const targetStudents = students.filter((s) => {
      if (classFilter !== 'ALL' && s.className !== classFilter) return false;
      if (sectionFilter !== 'ALL' && s.section !== sectionFilter) return false;
      if (studentFilter !== 'ALL' && s.studentId !== studentFilter) return false;
      return true;
    });

    return targetStudents
      .map((stu) => {
        const logs = monthScopedLogs.filter(
          (l) => l.studentId === stu.studentId
        );
        const stats = calculateStudentAttendanceStats(
          logs,
          latePenaltyThreshold
        );
        return {
          student: stu,
          totalLogs: logs.length,
          stats,
        };
      })
      .sort(
        (a, b) =>
          getClassOrderRank(
            a.student.className,
            a.student.section,
            effectiveCatalog
          ) -
            getClassOrderRank(
              b.student.className,
              b.student.section,
              effectiveCatalog
            ) ||
          a.student.className.localeCompare(b.student.className, undefined, {
            numeric: true,
          }) ||
          a.student.roll.localeCompare(b.student.roll, undefined, {
            numeric: true,
          })
      );
  }, [
    students,
    monthScopedLogs,
    classFilter,
    sectionFilter,
    studentFilter,
    latePenaltyThreshold,
    effectiveCatalog,
  ]);

  const studentSummaryRows = useMemo(() => {
    return allStudentSummaryRows.filter((row) => {
      if (statusFilter === 'ALL') return true;
      if (statusFilter === 'ALWAYS_PRESENT') {
        return (
          row.stats.presentCount > 0 &&
          row.stats.lateCount === 0 &&
          row.stats.directAbsentCount === 0
        );
      }
      if (statusFilter === 'Present') return row.stats.presentCount > 0;
      if (statusFilter === 'Late') return row.stats.lateCount > 0;
      if (statusFilter === 'Absent') return row.stats.effectiveAbsentCount > 0;
      if (statusFilter === 'Leave') return row.stats.leaveCount > 0;
      return true;
    });
  }, [allStudentSummaryRows, statusFilter]);

  const alwaysPresentStudentIds = useMemo(() => {
    return new Set(
      allStudentSummaryRows
        .filter(
          (row) =>
            row.stats.presentCount > 0 &&
            row.stats.lateCount === 0 &&
            row.stats.directAbsentCount === 0
        )
        .map((row) => row.student.studentId)
    );
  }, [allStudentSummaryRows]);

  const filteredLogs = useMemo(() => {
    if (statusFilter === 'ALL') return monthScopedLogs;
    if (statusFilter === 'ALWAYS_PRESENT') {
      return monthScopedLogs.filter((r) =>
        alwaysPresentStudentIds.has(r.studentId)
      );
    }
    return monthScopedLogs.filter((r) => r.status === statusFilter);
  }, [monthScopedLogs, statusFilter, alwaysPresentStudentIds]);

  const handleStatusFilterChange = (next: ReportStatusFilter) => {
    setStatusFilter(next);
    if (next === 'ALWAYS_PRESENT' && viewMode === 'logs') {
      setViewMode('sheet');
    }
  };

  const handleExportCsv = () => {
    const escapeCsv = (val: string | number) => {
      const str = String(val ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    let csvContent = '';
    if (viewMode === 'sheet') {
      const headers = [
        'Student ID',
        'Student Name',
        'Class & Section',
        'Roll',
        ...monthDays.map((d) => d.dayLabel),
        'P',
        'L',
        'Ab',
        'Late->Ab (3L=1Ab)',
        'Total Ab',
        'AL',
        'Attendance %',
      ];
      const rows = studentSummaryRows.map((row) => {
        const dayCells = monthDays.map((d) => {
          const st = recordLookup.get(`${d.dateStr}_${row.student.studentId}`);
          return st ? STATUS_SHORT_CODE[st] : '-';
        });
        return [
          row.student.studentId,
          row.student.name,
          formatClassDisplay(row.student.className, row.student.section),
          row.student.roll,
          ...dayCells,
          row.stats.presentCount,
          row.stats.lateCount,
          row.stats.directAbsentCount,
          row.stats.latePenaltyAbsences,
          row.stats.effectiveAbsentCount,
          row.stats.leaveCount,
          `${row.stats.attendancePercent}%`,
        ];
      });
      csvContent = [headers, ...rows]
        .map((row) => row.map(escapeCsv).join(','))
        .join('\n');
    } else if (viewMode === 'logs') {
      const headers = [
        'Date',
        'Student ID',
        'Student Name',
        'Class & Section',
        'Roll',
        'Code',
        'Status',
        'Scan Time',
        'Method',
      ];
      const rows = filteredLogs.map((r) => [
        r.date,
        r.studentId,
        r.name,
        formatClassDisplay(r.className, r.section),
        r.roll,
        STATUS_SHORT_CODE[r.status],
        r.status,
        r.scanTime,
        r.method,
      ]);
      csvContent = [headers, ...rows]
        .map((row) => row.map(escapeCsv).join(','))
        .join('\n');
    } else {
      const headers = [
        'Month',
        'Student ID',
        'Student Name',
        'Class & Section',
        'Roll',
        'Present (P)',
        'Late (L)',
        'Absent (Ab)',
        'Leave (AL)',
        'Late->Ab Penalty (3L=1Ab)',
        'Total Absent',
        'Attendance %',
      ];
      const rows = studentSummaryRows.map((r) => [
        selectedMonth,
        r.student.studentId,
        r.student.name,
        formatClassDisplay(r.student.className, r.student.section),
        r.student.roll,
        r.stats.presentCount,
        r.stats.lateCount,
        r.stats.directAbsentCount,
        r.stats.leaveCount,
        r.stats.latePenaltyAbsences,
        r.stats.effectiveAbsentCount,
        `${r.stats.attendancePercent}%`,
      ]);
      csvContent = [headers, ...rows]
        .map((row) => row.map(escapeCsv).join(','))
        .join('\n');
    }

    const blob = new Blob(['\uFEFF' + csvContent], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `monthly_attendance_${viewMode}_${selectedMonth}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div ref={printAreaRef} className="space-y-6">
      {/* Print-Only Institutional Header */}
      <div className="hidden print-only border-b border-slate-300 pb-4 mb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src={logoSrc}
              alt={schoolDisplayName}
              className="w-12 h-12 object-cover"
            />
            <div>
              <h1 className="text-xl font-bold text-slate-900">
                {schoolDisplayName}
              </h1>
              <p className="text-xs text-slate-600">{settings.schoolAddress}</p>
            </div>
          </div>
          <div className="text-right text-xs text-slate-600">
            <div className="font-bold text-slate-900">
              {t.reports.reportHeader} ({selectedMonth})
            </div>
            <div>
              {t.reports.generatedOn}: {today}
            </div>
          </div>
        </div>
      </div>

      {/* Screen Header */}
      <div className="no-print flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            {t.reports.title}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">{t.reports.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-emerald-700" />
            <span>{t.common.exportCsv}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              requestPrint({
                title: `${schoolDisplayName} — ${t.reports.reportHeader} (${selectedMonth})`,
                fileName: `attendance_report_${selectedMonth}`,
                element: printAreaRef.current,
                orientation: viewMode === 'sheet' ? 'landscape' : 'portrait',
              })
            }
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            <span>{t.reports.printReport}</span>
          </button>
        </div>
      </div>

      {/* Filter Bar (1-Month Selector + Class + Section + Student + Status) */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {t.reports.selectedMonth}
            </label>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => {
                if (e.target.value) setSelectedMonth(e.target.value);
              }}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {t.common.classLabel}
            </label>
            <select
              value={classFilter}
              onChange={(e) => {
                setClassFilter(e.target.value);
                setStudentFilter('ALL');
              }}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-700"
            >
              <option value="ALL">{t.common.allClasses}</option>
              {classes.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {t.common.sectionLabel}
            </label>
            <select
              value={sectionFilter}
              onChange={(e) => {
                setSectionFilter(e.target.value);
                setStudentFilter('ALL');
              }}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-700"
            >
              <option value="ALL">{t.common.allSections}</option>
              {sections.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {t.reports.studentFilter}
            </label>
            <select
              value={studentFilter}
              onChange={(e) => setStudentFilter(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-700"
            >
              <option value="ALL">{t.reports.allStudents}</option>
              {students
                .filter(
                  (s) =>
                    (classFilter === 'ALL' || s.className === classFilter) &&
                    (sectionFilter === 'ALL' || s.section === sectionFilter)
                )
                .map((s) => (
                  <option key={s.id} value={s.studentId}>
                    {s.name} ({s.studentId})
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              {t.reports.statusFilterLabel}
            </label>
            <select
              value={statusFilter}
              onChange={(e) =>
                handleStatusFilterChange(e.target.value as ReportStatusFilter)
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-800 font-medium"
            >
              <option value="ALL">{t.reports.allStatuses}</option>
              <option value="ALWAYS_PRESENT">{t.reports.alwaysPresent}</option>
              <option value="Present">{t.reports.onlyPresent}</option>
              <option value="Late">{t.reports.onlyLate}</option>
              <option value="Absent">{t.reports.onlyAbsent}</option>
              <option value="Leave">{t.reports.onlyLeave}</option>
            </select>
          </div>
        </div>

        {/* Bottom Filter Controls Row */}
        <div className="pt-2 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'ALL', label: t.reports.allStatuses },
                { id: 'ALWAYS_PRESENT', label: t.reports.alwaysPresent },
                { id: 'Present', label: t.reports.onlyPresent },
                { id: 'Late', label: t.reports.onlyLate },
                { id: 'Absent', label: t.reports.onlyAbsent },
                { id: 'Leave', label: t.reports.onlyLeave },
              ] as const
            ).map((btn) => {
              const active = statusFilter === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => handleStatusFilterChange(btn.id)}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-emerald-700 border-emerald-700 text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center p-1 bg-slate-100 rounded-lg shrink-0 self-start lg:self-auto">
            <button
              type="button"
              onClick={() => setViewMode('sheet')}
              className={`py-1.5 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'sheet'
                  ? 'bg-white text-emerald-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.reports.viewMonthlySheet}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('summary')}
              className={`py-1.5 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'summary'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.reports.viewSummary}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('logs')}
              className={`py-1.5 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'logs'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.reports.viewLogs}
            </button>
          </div>
        </div>
      </div>

      {/* 3 Late = 1 Absent Rule Notice + Legend */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm text-amber-900">
        <div className="flex items-center gap-3">
          <Clock className="w-4 h-4 text-amber-700 shrink-0" />
          <span>{t.reports.lateRuleBanner}</span>
        </div>
        <div className="flex items-center gap-3 text-xs font-mono-tabular shrink-0">
          <span className="text-emerald-700 font-semibold">P</span>
          <span className="text-amber-700 font-semibold">L</span>
          <span className="text-red-700 font-semibold">Ab</span>
          <span className="text-sky-700 font-semibold">AL</span>
        </div>
      </div>

      {/* Monthly Table Container */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {viewMode === 'sheet' ? (
          studentSummaryRows.length === 0 ? (
            <div className="px-6 py-14 text-center text-sm text-slate-500">
              {t.common.noData}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#46a8bf] bg-[#5bbed5] text-[11px] font-semibold text-slate-900 print-exact">
                    <th className="py-2.5 px-3 sticky left-0 z-10 bg-[#5bbed5] border-r border-[#46a8bf]/60 min-w-[180px] whitespace-nowrap">
                      {t.students.studentName}
                    </th>
                    {monthDays.map((day) => (
                      <th
                        key={day.dateStr}
                        title={day.isHoliday ? day.holidayReason : day.dateStr}
                        className={`py-2.5 px-1.5 text-center font-mono-tabular border-r border-[#46a8bf]/30 min-w-[28px] ${
                          day.isHoliday ? 'bg-[#46a8bf] text-slate-900' : ''
                        }`}
                      >
                        {day.dayLabel}
                      </th>
                    ))}
                    <th className="py-2.5 px-2.5 text-right border-l border-[#46a8bf]/60 text-slate-900 font-bold whitespace-nowrap">
                      P
                    </th>
                    <th className="py-2.5 px-2.5 text-right text-slate-900 font-bold whitespace-nowrap">
                      L
                    </th>
                    <th className="py-2.5 px-2.5 text-right text-slate-900 font-bold whitespace-nowrap">
                      Ab
                    </th>
                    <th className="py-2.5 px-2.5 text-right text-slate-900 font-bold whitespace-nowrap">
                      AL
                    </th>
                    <th className="py-2.5 px-2.5 text-right text-slate-900 font-bold whitespace-nowrap">
                      3L=Ab
                    </th>
                    <th className="py-2.5 px-2.5 text-right text-slate-900 font-bold whitespace-nowrap">
                      %
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {studentSummaryRows.map((row) => (
                    <tr key={row.student.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 sticky left-0 z-10 bg-white border-r border-slate-200 whitespace-nowrap">
                        <div className="font-semibold text-slate-900 truncate max-w-[170px]">
                          {row.student.name}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono-tabular">
                          {formatClassDisplay(
                            row.student.className,
                            row.student.section
                          )}{' '}
                          · {t.common.rollLabel} {row.student.roll}
                        </div>
                      </td>

                      {monthDays.map((day) => {
                        const status = recordLookup.get(
                          `${day.dateStr}_${row.student.studentId}`
                        );
                        return (
                          <td
                            key={day.dateStr}
                            title={
                              status
                                ? `${day.dateStr}: ${t.statuses[status]}`
                                : day.isHoliday
                                  ? `${day.dateStr}: ${day.holidayReason}`
                                  : day.dateStr
                            }
                            className={`py-2 px-1 text-center font-mono-tabular border-r border-slate-100 ${
                              status
                                ? CELL_CODE_STYLES[status]
                                : day.isHoliday
                                  ? 'bg-slate-100/80 text-slate-300'
                                  : 'text-slate-300'
                            }`}
                          >
                            {status ? STATUS_SHORT_CODE[status] : '·'}
                          </td>
                        );
                      })}

                      <td className="py-2.5 px-2.5 text-right font-mono-tabular font-semibold text-emerald-700 border-l border-slate-200">
                        {row.stats.presentCount}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono-tabular font-semibold text-amber-700">
                        {row.stats.lateCount}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono-tabular font-semibold text-red-700">
                        {row.stats.effectiveAbsentCount}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono-tabular text-sky-700">
                        {row.stats.leaveCount}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono-tabular text-amber-700">
                        {row.stats.latePenaltyAbsences > 0
                          ? `+${row.stats.latePenaltyAbsences}`
                          : 0}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono-tabular font-bold">
                        <span
                          className={
                            row.stats.workingDays > 0 &&
                            row.stats.attendancePercent < lowAttendanceThreshold
                              ? 'text-red-700'
                              : 'text-slate-900'
                          }
                        >
                          {row.stats.attendancePercent}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : viewMode === 'logs' ? (
          filteredLogs.length === 0 ? (
            <div className="px-6 py-14 text-center text-sm text-slate-500">
              {t.common.noData}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#46a8bf] bg-[#5bbed5] text-xs font-semibold text-slate-900 print-exact">
                    <th className="py-3 px-4">{t.common.date}</th>
                    <th className="py-3 px-4">{t.common.studentId}</th>
                    <th className="py-3 px-4">{t.students.studentName}</th>
                    <th className="py-3 px-4">{t.common.classLabel}</th>
                    <th className="py-3 px-4">{t.common.status}</th>
                    <th className="py-3 px-4">{t.common.time}</th>
                    <th className="py-3 px-4">{t.common.method}</th>
                    <th className="no-print py-3 px-4 text-right whitespace-nowrap">
                      WhatsApp
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {filteredLogs.map((r) => {
                    const waUrl = buildAttendanceWhatsAppUrl(
                      studentMap.get(r.studentId),
                      r,
                      settings,
                      lang
                    );
                    return (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono-tabular text-xs text-slate-700 whitespace-nowrap">
                        {r.date}
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-xs font-semibold text-emerald-800 whitespace-nowrap">
                        {r.studentId}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                        {r.name}
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {formatClassDisplay(r.className, r.section)} ·{' '}
                        {t.common.rollLabel} {r.roll}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusBadge status={r.status} compact />
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-xs text-slate-600 whitespace-nowrap">
                        {r.scanTime}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                        {r.method}
                      </td>
                      <td className="no-print py-3 px-4 text-right whitespace-nowrap">
                        {waUrl ? (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={t.common.sendWhatsApp}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#16a34a]/30 bg-[#16a34a]/10 hover:bg-[#16a34a] text-[#15803d] hover:text-white text-xs font-semibold transition-colors"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>{t.common.sendWhatsApp}</span>
                          </a>
                        ) : (
                          <span className="text-xs text-slate-300">—</span>
                        )}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : studentSummaryRows.length === 0 ? (
          <div className="px-6 py-14 text-center text-sm text-slate-500">
            {t.common.noData}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#46a8bf] bg-[#5bbed5] text-xs font-semibold text-slate-900 print-exact">
                  <th className="py-3 px-4">{t.common.studentId}</th>
                  <th className="py-3 px-4">{t.students.studentName}</th>
                  <th className="py-3 px-4">{t.common.classLabel}</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">
                    {t.reports.presentDays}
                  </th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">
                    {t.reports.lateDays}
                  </th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">
                    {t.reports.absentDays}
                  </th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">
                    {t.reports.leaveDays}
                  </th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">
                    {t.reports.latePenalty}
                  </th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">
                    {t.reports.effectiveAbsent}
                  </th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">
                    {t.reports.percentage}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {studentSummaryRows.map((row) => (
                  <tr key={row.student.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono-tabular text-xs font-semibold text-emerald-800 whitespace-nowrap">
                      {row.student.studentId}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                      {row.student.name}
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                      {formatClassDisplay(
                        row.student.className,
                        row.student.section
                      )}{' '}
                      · {t.common.rollLabel} {row.student.roll}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-emerald-700 font-semibold">
                      {row.stats.presentCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-amber-700 font-semibold">
                      {row.stats.lateCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-red-700 font-semibold">
                      {row.stats.directAbsentCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-sky-700">
                      {row.stats.leaveCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-amber-700 font-semibold">
                      {row.stats.latePenaltyAbsences > 0
                        ? `+${row.stats.latePenaltyAbsences}`
                        : 0}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-red-700 font-bold">
                      {row.stats.effectiveAbsentCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular font-bold">
                      <span
                        className={
                          row.stats.workingDays > 0 &&
                          row.stats.attendancePercent < lowAttendanceThreshold
                            ? 'text-red-700'
                            : 'text-slate-900'
                        }
                      >
                        {row.stats.attendancePercent}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
