import { useMemo, useState } from 'react';
import {
  CalendarOff,
  CheckCheck,
  CheckCircle2,
  Clock,
  FileCheck2,
  MessageCircle,
  Search,
  UserX,
  XCircle,
} from 'lucide-react';
import {
  formatClassDisplay,
  getEffectiveCatalog,
} from '../constants/classes';
import { useApp } from '../contexts/AppContext';
import { buildAttendanceWhatsAppUrl } from '../services/whatsappService';
import type { AttendanceStatus } from '../types/attendance';
import { checkIsHoliday, getTodayDateStr } from '../utils/dateUtils';
import { StudentAvatar } from './StudentAvatar';

export function ManualAttendanceView() {
  const {
    t,
    lang,
    students,
    attendance,
    settings,
    markManual,
    markVisiblePresent,
    finalizeDayAbsent,
  } = useApp();

  const [selectedDate, setSelectedDate] = useState(getTodayDateStr());
  const [classFilter, setClassFilter] = useState('ALL');
  const [sectionFilter, setSectionFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [banner, setBanner] = useState<{
    type: 'success' | 'warning';
    text: string;
  } | null>(null);
  const [confirmFinalize, setConfirmFinalize] = useState(false);

  const activeStudents = useMemo(
    () => students.filter((s) => s.active),
    [students]
  );

  const effectiveCatalog = useMemo(
    () => getEffectiveCatalog(settings.classCatalog),
    [settings.classCatalog]
  );

  const classes = useMemo(() => {
    const set = new Set([
      ...effectiveCatalog.map((c) => c.className),
      ...activeStudents.map((s) => s.className),
    ]);
    return Array.from(set);
  }, [effectiveCatalog, activeStudents]);

  const sections = useMemo(() => {
    const set = new Set([
      ...effectiveCatalog.flatMap((c) => c.sections),
      ...activeStudents.map((s) => s.section),
    ]);
    return Array.from(set);
  }, [effectiveCatalog, activeStudents]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeStudents
      .filter((s) => {
        if (classFilter !== 'ALL' && s.className !== classFilter) return false;
        if (sectionFilter !== 'ALL' && s.section !== sectionFilter) return false;
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.studentId.toLowerCase().includes(q) ||
          s.roll.toLowerCase().includes(q)
        );
      })
      .sort((a, b) =>
        a.className.localeCompare(b.className, undefined, { numeric: true }) ||
        a.roll.localeCompare(b.roll, undefined, { numeric: true })
      );
  }, [activeStudents, classFilter, sectionFilter, search]);

  const dayRecordMap = useMemo(() => {
    const map = new Map<string, (typeof attendance)[number]>();
    for (const r of attendance) {
      if (r.date === selectedDate) {
        map.set(r.studentId, r);
      }
    }
    return map;
  }, [attendance, selectedDate]);

  const holidayStatus = checkIsHoliday(selectedDate, settings);

  const handleFinalize = () => {
    setConfirmFinalize(false);
    const result = finalizeDayAbsent(selectedDate);
    if (result.blockedByHoliday) {
      setBanner({
        type: 'warning',
        text: t.manual.holidayBlocked
          .replace('{date}', selectedDate)
          .replace('{reason}', result.holidayReason),
      });
    } else if (result.markedCount === 0) {
      setBanner({ type: 'warning', text: t.manual.finalizeNone });
    } else {
      setBanner({
        type: 'success',
        text: t.manual.finalizeSuccess.replace(
          '{count}',
          String(result.markedCount)
        ),
      });
    }
  };

  const statusButtons: Array<{
    status: AttendanceStatus;
    icon: React.ComponentType<{ className?: string }>;
    activeCls: string;
  }> = [
    {
      status: 'Present',
      icon: CheckCircle2,
      activeCls: 'bg-emerald-700 text-white border-emerald-700',
    },
    {
      status: 'Late',
      icon: Clock,
      activeCls: 'bg-amber-600 text-white border-amber-600',
    },
    {
      status: 'Absent',
      icon: XCircle,
      activeCls: 'bg-red-600 text-white border-red-600',
    },
    {
      status: 'Leave',
      icon: FileCheck2,
      activeCls: 'bg-sky-600 text-white border-sky-600',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            {t.manual.title}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">{t.manual.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={filteredStudents.length === 0}
            onClick={() => markVisiblePresent(selectedDate, filteredStudents)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-semibold text-slate-800 cursor-pointer whitespace-nowrap"
          >
            <CheckCheck className="w-4 h-4 text-emerald-700" />
            <span>{t.manual.markAllPresent}</span>
          </button>

          <button
            type="button"
            disabled={activeStudents.length === 0}
            onClick={() => setConfirmFinalize(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <UserX className="w-4 h-4" />
            <span>{t.manual.finalizeBtn}</span>
          </button>
        </div>
      </div>

      {confirmFinalize && (
        <div className="bg-slate-900 text-white rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span>{t.manual.finalizeConfirm.replace('{date}', selectedDate)}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleFinalize}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
            >
              {t.common.save}
            </button>
            <button
              type="button"
              onClick={() => setConfirmFinalize(false)}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold cursor-pointer"
            >
              {t.common.cancel}
            </button>
          </div>
        </div>
      )}

      {/* Holiday Warning */}
      {holidayStatus.isHoliday && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-center gap-3 text-sm text-amber-900">
          <CalendarOff className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            {t.dashboard.holidayNotice}: <strong>{holidayStatus.reason}</strong> (
            {selectedDate})
          </span>
        </div>
      )}

      {/* Action Feedback Banner */}
      {banner && (
        <div
          className={`rounded-xl px-4 py-3 border text-sm flex items-center justify-between gap-3 ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs font-semibold underline cursor-pointer"
          >
            {t.common.close}
          </button>
        </div>
      )}

      {/* Filters Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <input
          type="date"
          value={selectedDate}
          onChange={(e) => {
            setSelectedDate(e.target.value);
            setBanner(null);
          }}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
        />

        <select
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
        >
          <option value="ALL">{t.common.allClasses}</option>
          {classes.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          value={sectionFilter}
          onChange={(e) => setSectionFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
        >
          <option value="ALL">{t.common.allSections}</option>
          {sections.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.common.search}
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
          />
        </div>
      </div>

      {/* Roll Call Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs font-medium text-slate-600">
          <span>
            {filteredStudents.length} {t.manual.studentsCount}
          </span>
          <span className="font-mono-tabular">{selectedDate}</span>
        </div>

        {filteredStudents.length === 0 ? (
          <div className="px-6 py-14 text-center text-sm text-slate-500">
            {t.common.noData}
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredStudents.map((stu) => {
              const rec = dayRecordMap.get(stu.studentId);
              return (
                <div
                  key={stu.id}
                  className="px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <StudentAvatar
                      name={stu.name}
                      photoUrl={stu.photoUrl}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {stu.name}
                      </div>
                      <div className="text-xs text-slate-500 font-mono-tabular flex items-center gap-2 flex-wrap">
                        <span>{stu.studentId}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {formatClassDisplay(stu.className, stu.section)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {t.common.rollLabel} {stu.roll}
                        </span>
                        {rec && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-slate-400">
                              {rec.scanTime} ({rec.method})
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 1-Click Status Buttons */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {statusButtons.map((btn) => {
                      const Icon = btn.icon;
                      const isActive = rec?.status === btn.status;
                      return (
                        <button
                          key={btn.status}
                          type="button"
                          onClick={() =>
                            markManual(selectedDate, stu, btn.status)
                          }
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                            isActive
                              ? btn.activeCls
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{t.statuses[btn.status]}</span>
                        </button>
                      );
                    })}
                    {rec && (() => {
                      const waUrl = buildAttendanceWhatsAppUrl(
                        stu,
                        rec,
                        settings,
                        lang
                      );
                      return waUrl ? (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={t.common.sendWhatsApp}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#16a34a]/30 bg-[#16a34a]/10 hover:bg-[#16a34a] text-[#15803d] hover:text-white text-xs font-semibold transition-colors whitespace-nowrap"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">WhatsApp</span>
                        </a>
                      ) : (
                        <span
                          title={t.common.noWhatsAppNumber}
                          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-300 text-xs whitespace-nowrap"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                        </span>
                      );
                    })()}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
