import { useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Banknote,
  CheckCircle2,
  Download,
  Printer,
  Search,
  X,
} from 'lucide-react';
import { SCHOOL_CREST_URL } from '../constants/assets';
import { formatClassDisplay, getEffectiveCatalog } from '../constants/classes';
import { useApp } from '../contexts/AppContext';
import type { Student } from '../types/attendance';
import { calculateStudentAttendanceStats } from '../utils/attendanceMath';
import { exportFineSheetToCsv } from '../utils/csvExport';
import { getTodayDateStr } from '../utils/dateUtils';
import { StudentAvatar } from './StudentAvatar';

interface ComputedFineRow {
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

export function FineTakaView() {
  const {
    t,
    lang,
    students,
    attendance,
    fineAdjustments,
    settings,
    recordFineTransaction,
    requestPrint,
  } = useApp();
  const printAreaRef = useRef<HTMLDivElement | null>(null);
  const schoolDisplayName =
    lang === 'bn' ? settings.schoolNameBn : settings.schoolName;
  const logoSrc = settings.schoolLogoUrl || SCHOOL_CREST_URL;
  const today = getTodayDateStr();

  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [classFilter, setClassFilter] = useState('ALL');
  const [sectionFilter, setSectionFilter] = useState('ALL');
  const [paymentFilter, setPaymentFilter] = useState<'ALL' | 'DUE' | 'PAID'>('ALL');
  const [search, setSearch] = useState('');

  // Modal state
  const [activeRow, setActiveRow] = useState<ComputedFineRow | null>(null);
  const [addPaid, setAddPaid] = useState<number>(0);
  const [addWaived, setAddWaived] = useState<number>(0);
  const [receiptNote, setReceiptNote] = useState<string>('');

  const fineRate = settings.finePerAbsentDay ?? 300;
  const currency = settings.fineCurrencySymbol || '৳';
  const includeLatePenalty = settings.includeLatePenaltyInFine !== false;
  const latePenaltyThreshold = settings.latePenaltyThreshold ?? 3;

  const catalog = useMemo(
    () => getEffectiveCatalog(settings.classCatalog),
    [settings.classCatalog]
  );

  const availableMonths = useMemo(() => {
    const set = new Set(attendance.map((r) => r.date.slice(0, 7)));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [attendance]);

  const availableSections = useMemo(() => {
    if (classFilter === 'ALL') {
      return Array.from(new Set(catalog.flatMap((c) => c.sections)));
    }
    return catalog.find((c) => c.className === classFilter)?.sections ?? [];
  }, [catalog, classFilter]);

  const adjustmentMap = useMemo(() => {
    return new Map(fineAdjustments.map((adj) => [adj.studentId, adj]));
  }, [fineAdjustments]);

  const allComputedRows = useMemo<ComputedFineRow[]>(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => s.active)
      .filter((s) => {
        if (classFilter !== 'ALL' && s.className !== classFilter) return false;
        if (sectionFilter !== 'ALL' && s.section !== sectionFilter) return false;
        if (
          q &&
          !s.name.toLowerCase().includes(q) &&
          !s.studentId.toLowerCase().includes(q) &&
          !s.roll.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .map((stu) => {
        const stuRecords = attendance.filter((r) => {
          if (r.studentId !== stu.studentId) return false;
          if (monthFilter !== 'ALL' && !r.date.startsWith(monthFilter)) return false;
          return true;
        });

        const stats = calculateStudentAttendanceStats(
          stuRecords,
          latePenaltyThreshold
        );
        const penaltyAbsent = includeLatePenalty ? stats.latePenaltyAbsences : 0;
        const billableAbsent = stats.directAbsentCount + penaltyAbsent;
        const grossFine = billableAbsent * fineRate;

        const adj = adjustmentMap.get(stu.studentId);
        const waivedAmount = Math.min(grossFine, adj?.waivedAmount ?? 0);
        const paidAmount = Math.min(
          Math.max(0, grossFine - waivedAmount),
          adj?.paidAmount ?? 0
        );
        const dueAmount = Math.max(0, grossFine - waivedAmount - paidAmount);

        return {
          student: stu,
          directAbsent: stats.directAbsentCount,
          penaltyAbsent,
          billableAbsent,
          grossFine,
          waivedAmount,
          paidAmount,
          dueAmount,
          note: adj?.lastReceiptNote ?? '',
        };
      })
      .sort(
        (a, b) =>
          b.dueAmount - a.dueAmount ||
          b.grossFine - a.grossFine ||
          a.student.className.localeCompare(b.student.className) ||
          Number(a.student.roll) - Number(b.student.roll)
      );
  }, [
    students,
    attendance,
    monthFilter,
    classFilter,
    sectionFilter,
    search,
    latePenaltyThreshold,
    includeLatePenalty,
    fineRate,
    adjustmentMap,
  ]);

  const visibleRows = useMemo(() => {
    if (paymentFilter === 'DUE') {
      return allComputedRows.filter((r) => r.dueAmount > 0);
    }
    if (paymentFilter === 'PAID') {
      return allComputedRows.filter((r) => r.grossFine > 0 && r.dueAmount === 0);
    }
    return allComputedRows;
  }, [allComputedRows, paymentFilter]);

  const totals = useMemo(() => {
    return allComputedRows.reduce(
      (acc, r) => ({
        gross: acc.gross + r.grossFine,
        paid: acc.paid + r.paidAmount,
        waived: acc.waived + r.waivedAmount,
        due: acc.due + r.dueAmount,
      }),
      { gross: 0, paid: 0, waived: 0, due: 0 }
    );
  }, [allComputedRows]);

  const openPaymentModal = (row: ComputedFineRow) => {
    setActiveRow(row);
    setAddPaid(row.dueAmount);
    setAddWaived(0);
    setReceiptNote(row.note || '');
  };

  const handleSaveTransaction = (e: FormEvent) => {
    e.preventDefault();
    if (!activeRow) return;
    recordFineTransaction(
      activeRow.student.studentId,
      Math.max(0, Number(addPaid) || 0),
      Math.max(0, Number(addWaived) || 0),
      receiptNote
    );
    setActiveRow(null);
  };

  if (settings.fineModuleEnabled === false) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
        <h1 className="text-xl font-bold text-slate-900">{t.fine.title}</h1>
        <p className="text-sm text-slate-600 mt-2">{t.fine.disabledNotice}</p>
      </div>
    );
  }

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
              {t.fine.title} ({monthFilter === 'ALL' ? t.portal.allMonths : monthFilter})
            </div>
            <div>
              {t.reports.generatedOn}: {today}
            </div>
          </div>
        </div>
      </div>

      {/* Header */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            {t.fine.title}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">{t.fine.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={visibleRows.length === 0}
            onClick={() =>
              exportFineSheetToCsv(
                monthFilter === 'ALL' ? 'all_time' : monthFilter,
                visibleRows,
                currency
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-emerald-700" />
            <span>{t.fine.exportFineCsv}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              requestPrint({
                title: `${schoolDisplayName} — ${t.fine.title}`,
                fileName: `fine_sheet_${monthFilter === 'ALL' ? 'all' : monthFilter}`,
                element: printAreaRef.current,
                orientation: 'landscape',
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{t.fine.printNotice}</span>
          </button>
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">
            {t.fine.ratePerDay}
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1 font-mono-tabular">
            {currency} {fineRate.toLocaleString()}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">
            {t.fine.totalFinesAssessed}
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1 font-mono-tabular">
            {currency} {totals.gross.toLocaleString()}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">
            {t.fine.totalCollected}
          </div>
          <div className="text-2xl font-bold text-emerald-700 mt-1 font-mono-tabular">
            {currency} {totals.paid.toLocaleString()}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">
            {t.fine.totalWaived}
          </div>
          <div className="text-2xl font-bold text-sky-700 mt-1 font-mono-tabular">
            {currency} {totals.waived.toLocaleString()}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 col-span-2 sm:col-span-1">
          <div className="text-xs font-medium text-slate-500">
            {t.fine.totalDue}
          </div>
          <div className="text-2xl font-bold text-red-700 mt-1 font-mono-tabular">
            {currency} {totals.due.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">
            {t.portal.monthFilter}
          </label>
          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="w-full px-3 py-2 text-xs font-mono-tabular border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">{t.portal.allMonths}</option>
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">
            {t.common.classLabel}
          </label>
          <select
            value={classFilter}
            onChange={(e) => {
              setClassFilter(e.target.value);
              setSectionFilter('ALL');
            }}
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">{t.common.allClasses}</option>
            {catalog.map((c) => (
              <option key={c.className} value={c.className}>
                {c.className}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">
            {t.common.sectionLabel}
          </label>
          <select
            value={sectionFilter}
            onChange={(e) => setSectionFilter(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">{t.common.allSections}</option>
            {availableSections.map((sec) => (
              <option key={sec} value={sec}>
                {sec}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">
            {t.fine.paymentStatus}
          </label>
          <select
            value={paymentFilter}
            onChange={(e) =>
              setPaymentFilter(e.target.value as 'ALL' | 'DUE' | 'PAID')
            }
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">{t.fine.allStatus}</option>
            <option value="DUE">{t.fine.onlyDue}</option>
            <option value="PAID">{t.fine.onlyPaid}</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">
            {t.common.search}
          </label>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.common.search}
              className="w-full pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {visibleRows.length === 0 ? (
          <div className="px-5 py-12 text-center text-sm text-slate-500">
            {t.common.noData}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#46a8bf] bg-[#5bbed5] text-xs font-semibold text-slate-900 print-exact">
                  <th className="py-3 px-4 whitespace-nowrap">{t.common.rollLabel}</th>
                  <th className="py-3 px-4 whitespace-nowrap">{t.students.studentName}</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">
                    {t.fine.directAbsentCol}
                  </th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">
                    {t.fine.penaltyAbsentCol}
                  </th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">
                    {t.fine.billableAbsentCol}
                  </th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">
                    {t.fine.grossFineCol}
                  </th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">
                    {t.fine.waivedCol}
                  </th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">
                    {t.fine.paidCol}
                  </th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">
                    {t.fine.dueCol}
                  </th>
                  <th className="no-print py-3 px-4 text-right whitespace-nowrap">
                    {t.common.actions}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {visibleRows.map((row) => (
                  <tr key={row.student.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono-tabular font-semibold text-slate-800 whitespace-nowrap">
                      {row.student.roll}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <StudentAvatar
                          name={row.student.name}
                          photoUrl={row.student.photoUrl}
                          size="sm"
                        />
                        <div>
                          <div className="font-semibold text-slate-900">
                            {row.student.name}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono-tabular">
                            {row.student.studentId} ·{' '}
                            {formatClassDisplay(
                              row.student.className,
                              row.student.section
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular text-slate-700">
                      {row.directAbsent}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular text-amber-700">
                      {row.penaltyAbsent}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular font-bold text-slate-900">
                      {row.billableAbsent}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-slate-900 whitespace-nowrap">
                      {currency} {row.grossFine.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-sky-700 whitespace-nowrap">
                      {currency} {row.waivedAmount.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-emerald-700 whitespace-nowrap">
                      {currency} {row.paidAmount.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular font-bold whitespace-nowrap">
                      {row.dueAmount > 0 ? (
                        <span className="text-red-700">
                          {currency} {row.dueAmount.toLocaleString()}
                        </span>
                      ) : row.grossFine === 0 ? (
                        <span className="text-slate-400 font-normal">
                          {t.fine.noFine}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>0</span>
                        </span>
                      )}
                    </td>
                    <td className="no-print py-3 px-4 text-right whitespace-nowrap">
                      {row.dueAmount > 0 && (
                        <button
                          type="button"
                          onClick={() => openPaymentModal(row)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                        >
                          <Banknote className="w-3.5 h-3.5" />
                          <span>{t.fine.collectBtn}</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Collect / Waive Modal */}
      {activeRow && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setActiveRow(null)}
        >
          <form
            onSubmit={handleSaveTransaction}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {t.fine.modalTitle}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {activeRow.student.name} ({activeRow.student.studentId})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveRow(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs">
              <div>
                <div className="text-slate-500">{t.fine.grossFineCol}</div>
                <div className="font-bold font-mono-tabular text-slate-900 mt-0.5">
                  {currency} {activeRow.grossFine}
                </div>
              </div>
              <div>
                <div className="text-slate-500">{t.fine.paidCol}</div>
                <div className="font-bold font-mono-tabular text-emerald-700 mt-0.5">
                  {currency} {activeRow.paidAmount}
                </div>
              </div>
              <div>
                <div className="text-slate-500">{t.fine.dueCol}</div>
                <div className="font-bold font-mono-tabular text-red-700 mt-0.5">
                  {currency} {activeRow.dueAmount}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.fine.addPaymentLabel} ({currency})
                </label>
                <input
                  type="number"
                  min={0}
                  max={activeRow.dueAmount}
                  value={addPaid}
                  onChange={(e) => setAddPaid(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.fine.addWaiverLabel} ({currency})
                </label>
                <input
                  type="number"
                  min={0}
                  max={activeRow.dueAmount}
                  value={addWaived}
                  onChange={(e) => setAddWaived(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setAddPaid(activeRow.dueAmount);
                  setAddWaived(0);
                }}
                className="px-2.5 py-1 rounded-md border border-emerald-200 bg-emerald-50 text-emerald-800 text-[11px] font-semibold cursor-pointer"
              >
                {t.fine.markFullPaidBtn}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddPaid(0);
                  setAddWaived(activeRow.dueAmount);
                }}
                className="px-2.5 py-1 rounded-md border border-sky-200 bg-sky-50 text-sky-800 text-[11px] font-semibold cursor-pointer"
              >
                {t.fine.waiveFullDueBtn}
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.fine.receiptNoteLabel}
              </label>
              <input
                type="text"
                value={receiptNote}
                onChange={(e) => setReceiptNote(e.target.value)}
                placeholder={t.fine.receiptPlaceholder}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveRow(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
              >
                {t.fine.savePaymentBtn}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
