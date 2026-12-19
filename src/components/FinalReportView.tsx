import { useMemo, useRef, useState } from 'react';
import { Clock, Download, FileSpreadsheet, Printer } from 'lucide-react';
import { SCHOOL_CREST_URL } from '../constants/assets';
import {
  formatClassDisplay,
  getEffectiveCatalog,
} from '../constants/classes';
import { useApp } from '../contexts/AppContext';
import type { AttendanceStatus, ClassGroupConfig } from '../types/attendance';
import { calculateStudentAttendanceStats } from '../utils/attendanceMath';
import { formatDateYYYYMMDD, getTodayDateStr } from '../utils/dateUtils';

type ReportStatusFilter = 'ALL' | AttendanceStatus | 'ALWAYS_PRESENT';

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

export function FinalReportView() {
  const { t, lang, students, attendance, settings, requestPrint } = useApp();
  const printAreaRef = useRef<HTMLDivElement | null>(null);

  const today = getTodayDateStr();
  const defaultFrom = useMemo(() => {
    const dt = new Date();
    dt.setDate(1);
    return formatDateYYYYMMDD(dt);
  }, []);

  const [fromDate, setFromDate] = useState(defaultFrom);
  const [toDate, setToDate] = useState(today);
  const [classFilter, setClassFilter] = useState('ALL');
  const [sectionFilter, setSectionFilter] = useState('ALL');
  const [studentFilter, setStudentFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<ReportStatusFilter>('ALL');

  const schoolDisplayName =
    lang === 'bn' ? settings.schoolNameBn : settings.schoolName;
  const logoSrc = settings.schoolLogoUrl || SCHOOL_CREST_URL;
  const latePenaltyThreshold = settings.latePenaltyThreshold ?? 3;
  const lowAttendanceThreshold = settings.lowAttendanceThreshold ?? 75;
  const effectiveCatalog = useMemo(
    () => getEffectiveCatalog(settings.classCatalog),
    [settings.classCatalog]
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

  const dateScopedLogs = useMemo(() => {
    return attendance.filter((r) => {
      if (fromDate && r.date < fromDate) return false;
      if (toDate && r.date > toDate) return false;
      if (classFilter !== 'ALL' && r.className !== classFilter) return false;
      if (sectionFilter !== 'ALL' && r.section !== sectionFilter) return false;
      if (studentFilter !== 'ALL' && r.studentId !== studentFilter) return false;
      return true;
    });
  }, [attendance, fromDate, toDate, classFilter, sectionFilter, studentFilter]);

  const filteredStudentRows = useMemo(() => {
    const targetStudents = students.filter((s) => {
      if (classFilter !== 'ALL' && s.className !== classFilter) return false;
      if (sectionFilter !== 'ALL' && s.section !== sectionFilter) return false;
      if (studentFilter !== 'ALL' && s.studentId !== studentFilter) return false;
      return true;
    });

    return targetStudents
      .map((stu) => {
        const logs = dateScopedLogs.filter((l) => l.studentId === stu.studentId);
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
      .filter((row) => {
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
  }, [
    students,
    dateScopedLogs,
    classFilter,
    sectionFilter,
    studentFilter,
    statusFilter,
    latePenaltyThreshold,
  ]);

  const classGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        className: string;
        section: string;
        displayTitle: string;
        rows: typeof filteredStudentRows;
        totalPresent: number;
        totalLate: number;
        totalDirectAbsent: number;
        totalPenaltyAbsent: number;
        totalEffectiveAbsent: number;
        totalLeave: number;
        totalWorkingDays: number;
        classAttendancePercent: number;
      }
    >();

    for (const row of filteredStudentRows) {
      const displayTitle = formatClassDisplay(
        row.student.className,
        row.student.section
      );
      const key = `${row.student.className}__${row.student.section}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          className: row.student.className,
          section: row.student.section,
          displayTitle,
          rows: [],
          totalPresent: 0,
          totalLate: 0,
          totalDirectAbsent: 0,
          totalPenaltyAbsent: 0,
          totalEffectiveAbsent: 0,
          totalLeave: 0,
          totalWorkingDays: 0,
          classAttendancePercent: 0,
        });
      }
      const group = map.get(key)!;
      group.rows.push(row);
      group.totalPresent += row.stats.presentCount;
      group.totalLate += row.stats.lateCount;
      group.totalDirectAbsent += row.stats.directAbsentCount;
      group.totalPenaltyAbsent += row.stats.latePenaltyAbsences;
      group.totalEffectiveAbsent += row.stats.effectiveAbsentCount;
      group.totalLeave += row.stats.leaveCount;
      group.totalWorkingDays += row.stats.workingDays;
    }

    const groups = Array.from(map.values());
    for (const g of groups) {
      g.rows.sort(
        (a, b) =>
          a.student.roll.localeCompare(b.student.roll, undefined, {
            numeric: true,
          }) || a.student.name.localeCompare(b.student.name)
      );
      const effectivePresent = Math.max(
        0,
        g.totalWorkingDays - g.totalEffectiveAbsent
      );
      g.classAttendancePercent =
        g.totalWorkingDays > 0
          ? Math.round((effectivePresent / g.totalWorkingDays) * 100)
          : 0;
    }

    return groups.sort(
      (a, b) =>
        getClassOrderRank(a.className, a.section, effectiveCatalog) -
        getClassOrderRank(b.className, b.section, effectiveCatalog)
    );
  }, [filteredStudentRows, effectiveCatalog]);

  const handleExportCsv = () => {
    const escapeCsv = (val: string | number) => {
      const str = String(val ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const headers = [
      'Class & Section',
      'Sl. No.',
      'Student ID',
      'Student Name',
      'Roll',
      "Father's Name",
      'Total Present (P)',
      'Total Late (L)',
      'Total Absent (Ab)',
      'Late->Ab Penalty (3L=1Ab)',
      'Total Effective Absent',
      'Total Leave (AL)',
      'Class Attendance %',
    ];

    const rows: Array<Array<string | number>> = [];
    for (const group of classGroups) {
      group.rows.forEach((r, idx) => {
        rows.push([
          group.displayTitle,
          idx + 1,
          r.student.studentId,
          r.student.name,
          r.student.roll,
          r.student.fatherName,
          r.stats.presentCount,
          r.stats.lateCount,
          r.stats.directAbsentCount,
          r.stats.latePenaltyAbsences,
          r.stats.effectiveAbsentCount,
          r.stats.leaveCount,
          `${r.stats.attendancePercent}%`,
        ]);
      });
    }

    const csvContent = [headers, ...rows]
      .map((row) => row.map(escapeCsv).join(','))
      .join('\n');

    const blob = new Blob(['\uFEFF' + csvContent], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `FINAL_REPORT_${fromDate}_to_${toDate}.csv`;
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
            <div className="font-bold text-slate-900 uppercase">
              {t.reports.finalReportTitle}
            </div>
            <div>
              {fromDate} — {toDate}
            </div>
            <div>
              {t.reports.generatedOn}: {today}
            </div>
          </div>
        </div>
      </div>

      {/* Screen Header */}
      <div className="no-print flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              {t.reports.finalReportTitle}
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              {t.reports.finalReportSub}
            </p>
          </div>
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
                title: `${schoolDisplayName} — ${t.reports.finalReportTitle} (${fromDate} - ${toDate})`,
                fileName: `final_report_${fromDate}_to_${toDate}`,
                element: printAreaRef.current,
                orientation: 'landscape',
              })
            }
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            <span>{t.reports.printReport}</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            {t.reports.fromDate}
          </label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular bg-white"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            {t.reports.toDate}
          </label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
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
              setStatusFilter(e.target.value as ReportStatusFilter)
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

      {/* 3 Late = 1 Absent Rule Notice */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm text-amber-900">
        <div className="flex items-center gap-3">
          <Clock className="w-4 h-4 text-amber-700 shrink-0" />
          <span>{t.reports.lateRuleBanner}</span>
        </div>
        <span className="hidden sm:inline font-mono-tabular text-xs font-semibold text-amber-800 whitespace-nowrap">
          {classGroups.length} {t.common.classLabel} · {filteredStudentRows.length}{' '}
          {t.reports.studentsInClass}
        </span>
      </div>

      {/* Class-Wise FINAL REPORT Tables */}
      {classGroups.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl px-6 py-14 text-center text-sm text-slate-500">
          {t.common.noData}
        </div>
      ) : (
        <div className="space-y-6">
          {classGroups.map((group) => (
            <div
              key={group.key}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden print-break-inside-avoid"
            >
              {/* Class Header */}
              <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="text-sm font-bold text-slate-900">
                    {group.displayTitle}
                  </span>
                  <span className="text-xs text-slate-500 font-mono-tabular">
                    ({group.rows.length} {t.reports.studentsInClass})
                  </span>
                </div>
                <div className="text-xs font-semibold text-slate-700 font-mono-tabular">
                  {t.reports.classPercentCol}:{' '}
                  <span
                    className={
                      group.totalWorkingDays > 0 &&
                      group.classAttendancePercent < lowAttendanceThreshold
                        ? 'text-red-700'
                        : 'text-emerald-700'
                    }
                  >
                    {group.classAttendancePercent}%
                  </span>
                </div>
              </div>

              {/* Class Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#46a8bf] bg-[#5bbed5] text-xs font-semibold text-slate-900 print-exact">
                      <th className="py-3 px-4 whitespace-nowrap">
                        {t.reports.serialNo}
                      </th>
                      <th className="py-3 px-4 whitespace-nowrap">
                        {t.students.studentName}
                      </th>
                      <th className="py-3 px-4 whitespace-nowrap">
                        {t.common.rollLabel}
                      </th>
                      <th className="py-3 px-4 whitespace-nowrap">
                        {t.common.fatherName}
                      </th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">
                        {t.reports.totalPresentCol}
                      </th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">
                        {t.reports.totalLateCol}
                      </th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">
                        {t.reports.totalAbsentCol}
                      </th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">
                        {t.reports.totalLeaveCol}
                      </th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">
                        {t.reports.classPercentCol}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {group.rows.map((row, idx) => (
                      <tr key={row.student.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono-tabular text-xs font-semibold text-slate-500 whitespace-nowrap">
                          {String(idx + 1).padStart(2, '0')}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-semibold text-slate-900">
                            {row.student.name}
                          </div>
                          <div className="text-[11px] font-mono-tabular text-slate-500">
                            {row.student.studentId}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono-tabular text-xs font-semibold text-slate-800 whitespace-nowrap">
                          {row.student.roll}
                        </td>
                        <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                          {row.student.fatherName}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-emerald-700 font-semibold">
                          {row.stats.presentCount}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-amber-700 font-semibold">
                          {row.stats.lateCount}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-red-700 font-semibold whitespace-nowrap">
                          <span>{row.stats.effectiveAbsentCount}</span>
                          {row.stats.latePenaltyAbsences > 0 && (
                            <span className="ml-1 text-[11px] font-normal text-amber-700">
                              (+{row.stats.latePenaltyAbsences}L)
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-sky-700 font-semibold">
                          {row.stats.leaveCount}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular font-bold whitespace-nowrap">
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
                  <tfoot>
                    <tr className="border-t-2 border-slate-200 bg-slate-50 text-xs font-bold text-slate-800">
                      <td colSpan={4} className="py-3 px-4">
                        {t.reports.classTotalLabel}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-emerald-800">
                        {group.totalPresent}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-amber-800">
                        {group.totalLate}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-red-800">
                        {group.totalEffectiveAbsent}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-sky-800">
                        {group.totalLeave}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-slate-900">
                        {group.classAttendancePercent}%
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
