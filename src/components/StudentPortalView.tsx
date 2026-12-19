import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  CheckSquare,
  Clock,
  Download,
  FileCode2,
  FileCheck2,
  FileDown,
  FilePlus2,
  Loader2,
  Printer,
  XCircle,
} from 'lucide-react';
import { formatClassDisplay } from '../constants/classes';
import { useApp } from '../contexts/AppContext';
import { DEFAULT_DAILY_CHECK_ITEMS } from '../services/storageService';
import type { AttendanceStatus } from '../types/attendance';
import { calculateStudentAttendanceStats } from '../utils/attendanceMath';
import { StatusBadge } from './StatusBadge';
import { StudentAvatar } from './StudentAvatar';
import {
  downloadIdCardPng,
  downloadIdCardsA4Pdf,
  downloadSingleIdCardPsd,
  StudentIdCard,
} from './StudentIdCard';

export function StudentPortalView() {
  const {
    user,
    t,
    lang,
    students,
    attendance,
    dailyChecks,
    fineAdjustments,
    settings,
    setActiveTab,
    requestPrint,
  } = useApp();
  const idCardPrintRef = useRef<HTMLDivElement | null>(null);

  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AttendanceStatus>('ALL');
  const [exportBusy, setExportBusy] = useState<null | 'pdf' | 'psd'>(null);

  const studentProfile = useMemo(() => {
    if (students.length === 0) return null;
    if (user?.studentId) {
      const target = user.studentId.trim().toUpperCase();
      const matched = students.find(
        (s) => s.studentId.trim().toUpperCase() === target
      );
      if (matched) return matched;
    }
    return students[0];
  }, [students, user?.studentId]);

  const studentRecords = useMemo(() => {
    if (!studentProfile) return [];
    return attendance
      .filter((r) => r.studentId === studentProfile.studentId)
      .sort(
        (a, b) =>
          b.date.localeCompare(a.date) || b.scanTime.localeCompare(a.scanTime)
      );
  }, [attendance, studentProfile]);

  const availableMonths = useMemo(() => {
    const set = new Set(studentRecords.map((r) => r.date.slice(0, 7)));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [studentRecords]);

  const monthScopedRecords = useMemo(() => {
    if (monthFilter === 'ALL') return studentRecords;
    return studentRecords.filter((r) => r.date.startsWith(monthFilter));
  }, [studentRecords, monthFilter]);

  const latePenaltyThreshold = settings.latePenaltyThreshold ?? 3;
  const lowAttendanceThreshold = settings.lowAttendanceThreshold ?? 75;

  const stats = useMemo(
    () => calculateStudentAttendanceStats(monthScopedRecords, latePenaltyThreshold),
    [monthScopedRecords, latePenaltyThreshold]
  );

  const visibleRecords = useMemo(() => {
    if (statusFilter === 'ALL') return monthScopedRecords;
    return monthScopedRecords.filter((r) => r.status === statusFilter);
  }, [monthScopedRecords, statusFilter]);

  const latestDailyCheck = useMemo(() => {
    if (!studentProfile) return null;
    const list = dailyChecks
      .filter((r) => r.studentId === studentProfile.studentId)
      .sort((a, b) => b.date.localeCompare(a.date));
    return list[0] ?? null;
  }, [dailyChecks, studentProfile]);

  const enabledCheckItems = useMemo(() => {
    const items =
      settings.dailyCheckItems && settings.dailyCheckItems.length > 0
        ? settings.dailyCheckItems
        : DEFAULT_DAILY_CHECK_ITEMS;
    return items.filter((i) => i.enabled !== false);
  }, [settings.dailyCheckItems]);

  const fineSummary = useMemo(() => {
    const rate = settings.finePerAbsentDay ?? 300;
    const currency = settings.fineCurrencySymbol || '৳';
    const includeLate = settings.includeLatePenaltyInFine !== false;
    const billableAbsent =
      stats.directAbsentCount + (includeLate ? stats.latePenaltyAbsences : 0);
    const grossFine = billableAbsent * rate;
    const adj = studentProfile
      ? fineAdjustments.find((f) => f.studentId === studentProfile.studentId)
      : undefined;
    const waived = Math.min(grossFine, adj?.waivedAmount ?? 0);
    const paid = Math.min(Math.max(0, grossFine - waived), adj?.paidAmount ?? 0);
    const due = Math.max(0, grossFine - waived - paid);
    return { rate, currency, billableAbsent, grossFine, waived, paid, due };
  }, [stats, settings, studentProfile, fineAdjustments]);

  if (!studentProfile) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            {t.portal.title}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">{t.portal.subtitle}</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-8 sm:p-12 text-center max-w-xl mx-auto">
          <h2 className="text-lg font-bold text-slate-900">
            {t.portal.noProfileTitle}
          </h2>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">
            {t.portal.noProfileDesc}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            {t.portal.title}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">{t.portal.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label={t.portal.monthFilter}
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="px-3 py-2 text-xs font-semibold border border-slate-200 rounded-lg bg-white text-slate-800 font-mono-tabular focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
          >
            <option value="ALL">{t.portal.allMonths}</option>
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <select
            aria-label={t.reports.statusFilterLabel}
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'ALL' | AttendanceStatus)
            }
            className="px-3 py-2 text-xs font-semibold border border-slate-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
          >
            <option value="ALL">{t.reports.allStatuses}</option>
            <option value="Present">{t.reports.onlyPresent}</option>
            <option value="Late">{t.reports.onlyLate}</option>
            <option value="Absent">{t.reports.onlyAbsent}</option>
            <option value="Leave">{t.reports.onlyLeave}</option>
          </select>

          {settings.leaveModuleEnabled !== false && (
            <button
              type="button"
              onClick={() => setActiveTab('leave')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>{t.portal.applyLeaveBtn}</span>
            </button>
          )}
        </div>
      </div>

      {/* Student Profile Summary Strip */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <StudentAvatar
            name={studentProfile.name}
            photoUrl={studentProfile.photoUrl}
            size="lg"
          />
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900 truncate">
              {studentProfile.name}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 truncate">
              {t.common.fatherName}: {studentProfile.fatherName}
            </p>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 mt-1">
              <span className="font-mono-tabular font-semibold text-emerald-800">
                {studentProfile.studentId}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-slate-800">
                {formatClassDisplay(
                  studentProfile.className,
                  studentProfile.section
                )}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">
                {t.common.rollLabel} {studentProfile.roll}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 shrink-0 border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-200">
          <div className="text-right">
            <div className="text-xs text-slate-500">{t.reports.percentage}</div>
            <div
              className={`text-2xl font-bold font-mono-tabular ${
                stats.workingDays > 0 &&
                stats.attendancePercent < lowAttendanceThreshold
                  ? 'text-red-700'
                  : 'text-emerald-700'
              }`}
            >
              {stats.attendancePercent}%
            </div>
          </div>
        </div>
      </div>

      {/* 3-Late = 1-Absent Rule Banner */}
      <div className="no-print bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-center gap-3 text-xs sm:text-sm text-amber-900">
        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
        <span>{t.portal.lateRuleNote}</span>
      </div>

      {/* KPI Metrics Grid */}
      <div className="no-print grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t.reports.presentDays}</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 mt-2 font-mono-tabular">
            {stats.presentCount}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t.reports.lateDays}</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-amber-700 mt-2 font-mono-tabular">
            {stats.lateCount}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t.reports.absentDays}</span>
            <XCircle className="w-4 h-4 text-red-600" />
          </div>
          <div className="text-2xl font-bold text-red-700 mt-2 font-mono-tabular">
            {stats.directAbsentCount}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t.reports.leaveDays}</span>
            <FileCheck2 className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-2xl font-bold text-sky-700 mt-2 font-mono-tabular">
            {stats.leaveCount}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500 truncate">
            {t.reports.latePenalty}
          </div>
          <div className="text-2xl font-bold text-amber-700 mt-2 font-mono-tabular">
            {stats.latePenaltyAbsences}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500 truncate">
            {t.reports.effectiveAbsent}
          </div>
          <div className="text-2xl font-bold text-red-700 mt-2 font-mono-tabular">
            {stats.effectiveAbsentCount}
          </div>
        </div>
      </div>

      {/* Student Fine Taka & Daily Check Summary */}
      {(settings.fineModuleEnabled !== false ||
        settings.dailyCheckEnabled !== false) && (
        <div className="no-print grid grid-cols-1 lg:grid-cols-2 gap-6">
          {settings.fineModuleEnabled !== false && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Banknote className="w-4 h-4 text-emerald-700" />
                  <span>{t.portal.myFineTitle}</span>
                </h3>
                <span className="text-xs font-mono-tabular text-slate-500">
                  {fineSummary.billableAbsent} × {fineSummary.currency}{' '}
                  {fineSummary.rate}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2 text-center bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs">
                <div>
                  <div className="text-slate-500">{t.fine.grossFineCol}</div>
                  <div className="font-bold font-mono-tabular text-slate-900 mt-0.5">
                    {fineSummary.currency} {fineSummary.grossFine.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">{t.fine.waivedCol}</div>
                  <div className="font-bold font-mono-tabular text-sky-700 mt-0.5">
                    {fineSummary.currency} {fineSummary.waived.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">{t.fine.paidCol}</div>
                  <div className="font-bold font-mono-tabular text-emerald-700 mt-0.5">
                    {fineSummary.currency} {fineSummary.paid.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">{t.fine.dueCol}</div>
                  <div className="font-bold font-mono-tabular text-red-700 mt-0.5">
                    {fineSummary.currency} {fineSummary.due.toLocaleString()}
                  </div>
                </div>
              </div>
            </div>
          )}

          {settings.dailyCheckEnabled !== false && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <CheckSquare className="w-4 h-4 text-emerald-700" />
                  <span>{t.portal.myDailyCheckTitle}</span>
                </h3>
                {latestDailyCheck && (
                  <span className="text-xs font-mono-tabular text-slate-500">
                    {latestDailyCheck.date}
                  </span>
                )}
              </div>
              {!latestDailyCheck ? (
                <p className="text-xs text-slate-500">{t.common.noData}</p>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    {enabledCheckItems.map((item) => {
                      const ok = Boolean(latestDailyCheck.checks[item.id]);
                      return (
                        <span
                          key={item.id}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border ${
                            ok
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-red-50 border-red-200 text-red-800'
                          }`}
                        >
                          <span>{ok ? '✓' : '✗'}</span>
                          <span>
                            {lang === 'bn' ? item.labelBn : item.labelEn}
                          </span>
                        </span>
                      );
                    })}
                  </div>
                  {latestDailyCheck.otherNote && (
                    <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                      <strong>{t.dailyCheck.otherCol}:</strong>{' '}
                      {latestDailyCheck.otherNote}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* History + Digital ID Card */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Attendance History Table */}
        <div className="no-print xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              {t.portal.historyTitle}
            </h3>
            <span className="text-xs font-mono-tabular text-slate-500">
              {visibleRecords.length}
            </span>
          </div>

          {visibleRecords.length === 0 ? (
            <div className="px-5 py-12 text-center text-sm text-slate-500">
              {t.common.noData}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#46a8bf] bg-[#5bbed5] text-xs font-semibold text-slate-900 print-exact">
                    <th className="py-3 px-4">{t.common.date}</th>
                    <th className="py-3 px-4">{t.common.status}</th>
                    <th className="py-3 px-4">{t.common.time}</th>
                    <th className="py-3 px-4">{t.common.method}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {visibleRecords.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono-tabular text-xs font-medium text-slate-800 whitespace-nowrap">
                        {rec.date}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusBadge status={rec.status} compact />
                      </td>
                      <td className="py-3 px-4 font-mono-tabular text-xs text-slate-600 whitespace-nowrap">
                        {rec.scanTime}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                        {rec.method}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* My Digital ID Card */}
        <div
          ref={idCardPrintRef}
          className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex flex-col items-center space-y-4 print:border-0"
        >
          <div className="no-print w-full flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              {t.portal.myIdCard}
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  downloadIdCardPng(studentProfile, settings, lang)
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-emerald-700" />
                <span>PNG</span>
              </button>
              <button
                type="button"
                disabled={exportBusy !== null}
                onClick={async () => {
                  setExportBusy('pdf');
                  try {
                    await downloadIdCardsA4Pdf(
                      [studentProfile],
                      settings,
                      `${studentProfile.studentId}_ID_Card_A4`
                    );
                  } finally {
                    setExportBusy(null);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-800 cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                {exportBusy === 'pdf' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileDown className="w-3.5 h-3.5" />
                )}
                <span>PDF</span>
              </button>
              <button
                type="button"
                disabled={exportBusy !== null}
                onClick={async () => {
                  setExportBusy('psd');
                  try {
                    await downloadSingleIdCardPsd(studentProfile, settings);
                  } finally {
                    setExportBusy(null);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-xs font-semibold text-sky-800 cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                {exportBusy === 'psd' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileCode2 className="w-3.5 h-3.5" />
                )}
                <span>PSD</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  requestPrint({
                    title: `${studentProfile.name} — ${t.portal.myIdCard}`,
                    fileName: `id_card_${studentProfile.studentId}`,
                    element: idCardPrintRef.current,
                    orientation: 'portrait',
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{t.common.print}</span>
              </button>
            </div>
          </div>

          <StudentIdCard
            student={studentProfile}
            settings={settings}
            lang={lang}
          />

          <p className="no-print text-xs text-slate-500 text-center max-w-xs">
            {t.students.idCardHint}
          </p>
        </div>
      </div>
    </div>
  );
}
