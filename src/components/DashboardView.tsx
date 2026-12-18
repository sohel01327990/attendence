import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarOff,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  QrCode,
  TrendingUp,
  Users,
  XCircle,
} from 'lucide-react';
import { formatClassDisplay } from '../constants/classes';
import { useApp } from '../contexts/AppContext';
import { calculateStudentAttendanceStats } from '../utils/attendanceMath';
import {
  checkIsHoliday,
  getLastNSchoolDays,
  getTodayDateStr,
} from '../utils/dateUtils';
import { StudentAvatar } from './StudentAvatar';

export function DashboardView() {
  const { t, students, attendance, settings, setActiveTab } = useApp();

  const today = getTodayDateStr();
  const holidayCheck = checkIsHoliday(today, settings);
  const activeStudents = useMemo(
    () => students.filter((s) => s.active),
    [students]
  );

  const todayRecords = useMemo(
    () => attendance.filter((r) => r.date === today),
    [attendance, today]
  );

  const stats = useMemo(() => {
    const total = activeStudents.length;
    const present = todayRecords.filter((r) => r.status === 'Present').length;
    const late = todayRecords.filter((r) => r.status === 'Late').length;
    const absent = todayRecords.filter((r) => r.status === 'Absent').length;
    const attended = present + late;
    const rate = total > 0 ? Math.round((attended / total) * 100) : 0;
    return { total, present, late, absent, rate };
  }, [activeStudents.length, todayRecords]);

  // Class-wise breakdown for today
  const classBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { className: string; total: number; present: number; late: number; absent: number }
    >();
    const todayMap = new Map(todayRecords.map((r) => [r.studentId, r.status]));

    for (const s of activeStudents) {
      const label = formatClassDisplay(s.className, s.section);
      if (!map.has(label)) {
        map.set(label, {
          className: label,
          total: 0,
          present: 0,
          late: 0,
          absent: 0,
        });
      }
      const entry = map.get(label)!;
      entry.total += 1;
      const st = todayMap.get(s.studentId);
      if (st === 'Present') entry.present += 1;
      else if (st === 'Late') entry.late += 1;
      else if (st === 'Absent') entry.absent += 1;
    }

    return Array.from(map.values());
  }, [activeStudents, todayRecords]);

  // Last 7 school days attendance trend
  const weeklyTrend = useMemo(() => {
    const days = getLastNSchoolDays(7, settings, today);
    return days.map((dateStr) => {
      const dayLogs = attendance.filter((r) => r.date === dateStr);
      const attended = dayLogs.filter(
        (r) => r.status === 'Present' || r.status === 'Late'
      ).length;
      const denom = Math.max(activeStudents.length, dayLogs.length);
      const pct = denom > 0 ? Math.round((attended / denom) * 100) : 0;
      const shortDate = dateStr.slice(5); // MM-DD
      return { dateStr, shortDate, pct, attended, total: denom };
    });
  }, [attendance, settings, today, activeStudents.length]);

  const latePenaltyThreshold = settings.latePenaltyThreshold ?? 3;
  const lowAttendanceThreshold = settings.lowAttendanceThreshold ?? 75;

  // Low Attendance Alerts: <threshold% overall (with 3-Late = 1-Absent rule) OR 3+ consecutive absences
  const lowAttendanceAlerts = useMemo(() => {
    return activeStudents
      .map((student) => {
        const logs = attendance
          .filter((r) => r.studentId === student.studentId)
          .sort((a, b) => b.date.localeCompare(a.date));

        if (logs.length === 0) return null;

        let consecutiveAbsences = 0;
        for (const log of logs) {
          if (log.status === 'Absent') {
            consecutiveAbsences += 1;
          } else {
            break;
          }
        }

        const stuStats = calculateStudentAttendanceStats(
          logs,
          latePenaltyThreshold
        );
        if (stuStats.workingDays === 0) return null;
        const rate = stuStats.attendancePercent;

        if (consecutiveAbsences >= 3 || rate < lowAttendanceThreshold) {
          return {
            student,
            consecutiveAbsences,
            rate,
            totalLogs: stuStats.workingDays,
          };
        }
        return null;
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => a.rate - b.rate);
  }, [activeStudents, attendance, latePenaltyThreshold, lowAttendanceThreshold]);

  const [hoveredDay, setHoveredDay] = useState<number | null>(null);

  if (students.length === 0) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              {t.dashboard.title}
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">{t.dashboard.subtitle}</p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-8 sm:p-12 text-center max-w-2xl mx-auto mt-8">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mx-auto mb-4">
            <Users className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">
            {t.dashboard.emptyTitle}
          </h2>
          <p className="text-sm text-slate-600 mt-2 max-w-md mx-auto leading-relaxed">
            {t.dashboard.emptyDesc}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 mt-6">
            <button
              type="button"
              onClick={() => setActiveTab('students')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>{t.students.addStudent}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // SVG Trend chart coordinate helpers
  const chartW = 540;
  const chartH = 190;
  const padX = 36;
  const padY = 22;
  const plotW = chartW - padX * 2;
  const plotH = chartH - padY * 2;

  const trendPoints = weeklyTrend.map((d, idx) => {
    const x =
      weeklyTrend.length > 1
        ? padX + (idx / (weeklyTrend.length - 1)) * plotW
        : padX + plotW / 2;
    const y = padY + plotH - (d.pct / 100) * plotH;
    return { ...d, x, y };
  });

  const polylinePath = trendPoints.map((p) => `${p.x},${p.y}`).join(' ');
  const areaPath =
    trendPoints.length > 0
      ? `M ${trendPoints[0].x},${padY + plotH} ` +
        trendPoints.map((p) => `L ${p.x},${p.y}`).join(' ') +
        ` L ${trendPoints[trendPoints.length - 1].x},${padY + plotH} Z`
      : '';

  return (
    <div className="space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            {t.dashboard.title}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {t.dashboard.subtitle} · <span className="font-mono-tabular">{today}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setActiveTab('manual')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <ClipboardCheck className="w-4 h-4 text-slate-500" />
            <span>{t.dashboard.quickManualBtn}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('scanner')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <QrCode className="w-4 h-4" />
            <span>{t.dashboard.quickScanBtn}</span>
          </button>
        </div>
      </div>

      {/* Holiday Notice */}
      {holidayCheck.isHoliday && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-center gap-3 text-sm text-amber-900">
          <CalendarOff className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            <strong>{t.dashboard.holidayNotice}:</strong> {holidayCheck.reason} ({today})
          </span>
        </div>
      )}

      {/* 5-Card Real-Time KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t.dashboard.totalStudents}</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2 font-mono-tabular">
            {stats.total}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t.dashboard.presentToday}</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 mt-2 font-mono-tabular">
            {stats.present}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t.dashboard.absentToday}</span>
            <XCircle className="w-4 h-4 text-red-600" />
          </div>
          <div className="text-2xl font-bold text-red-700 mt-2 font-mono-tabular">
            {stats.absent}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t.dashboard.lateToday}</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-amber-700 mt-2 font-mono-tabular">
            {stats.late}
          </div>
        </div>

        <div className="col-span-2 sm:col-span-1 bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t.dashboard.attendanceRate}</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2 font-mono-tabular">
            {stats.rate}%
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Class-wise Attendance Bar Chart */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-5">
            <h2 className="text-base font-semibold text-slate-900">
              {t.dashboard.classWiseTitle}
            </h2>
            <div className="flex items-center gap-3 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" />
                {t.statuses.Present}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
                {t.statuses.Late}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-red-500" />
                {t.statuses.Absent}
              </span>
            </div>
          </div>

          {classBreakdown.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-12 text-sm text-slate-400">
              {t.common.noData}
            </div>
          ) : (
            <div className="space-y-3.5 flex-1">
              {classBreakdown.map((cls) => {
                const presentW = cls.total > 0 ? (cls.present / cls.total) * 100 : 0;
                const lateW = cls.total > 0 ? (cls.late / cls.total) * 100 : 0;
                const absentW = cls.total > 0 ? (cls.absent / cls.total) * 100 : 0;
                return (
                  <div key={cls.className} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800">
                        {cls.className}
                      </span>
                      <span className="text-slate-500 font-mono-tabular">
                        {cls.present + cls.late}/{cls.total} ·{' '}
                        {cls.total > 0
                          ? Math.round(((cls.present + cls.late) / cls.total) * 100)
                          : 0}
                        %
                      </span>
                    </div>
                    <div className="h-3 w-full bg-slate-100 rounded-md overflow-hidden flex">
                      {presentW > 0 && (
                        <div
                          style={{ width: `${presentW}%` }}
                          className="bg-emerald-600 h-full transition-all"
                          title={`${t.statuses.Present}: ${cls.present}`}
                        />
                      )}
                      {lateW > 0 && (
                        <div
                          style={{ width: `${lateW}%` }}
                          className="bg-amber-500 h-full transition-all"
                          title={`${t.statuses.Late}: ${cls.late}`}
                        />
                      )}
                      {absentW > 0 && (
                        <div
                          style={{ width: `${absentW}%` }}
                          className="bg-red-500 h-full transition-all"
                          title={`${t.statuses.Absent}: ${cls.absent}`}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Weekly Attendance Trend SVG Chart */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-3">
            <h2 className="text-base font-semibold text-slate-900">
              {t.dashboard.weeklyTrendTitle}
            </h2>
            {hoveredDay !== null && trendPoints[hoveredDay] && (
              <span className="text-xs font-mono-tabular text-emerald-700 font-semibold">
                {trendPoints[hoveredDay].dateStr}: {trendPoints[hoveredDay].pct}% (
                {trendPoints[hoveredDay].attended}/{trendPoints[hoveredDay].total})
              </span>
            )}
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="w-full h-48 select-none"
              role="img"
              aria-label={t.dashboard.weeklyTrendTitle}
            >
              <defs>
                <linearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#059669" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#059669" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Horizontal Gridlines */}
              {[0, 25, 50, 75, 100].map((val) => {
                const y = padY + plotH - (val / 100) * plotH;
                return (
                  <g key={val}>
                    <line
                      x1={padX}
                      y1={y}
                      x2={chartW - padX}
                      y2={y}
                      stroke="#e2e8f0"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={padX - 6}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-slate-400 text-[10px]"
                      style={{ fontFamily: 'var(--font-mono)' }}
                    >
                      {val}%
                    </text>
                  </g>
                );
              })}

              {/* Area + Line */}
              {areaPath && <path d={areaPath} fill="url(#trendGrad)" />}
              {polylinePath && (
                <polyline
                  fill="none"
                  stroke="#059669"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={polylinePath}
                />
              )}

              {/* Data Points + Date Labels */}
              {trendPoints.map((pt, idx) => (
                <g
                  key={pt.dateStr}
                  onMouseEnter={() => setHoveredDay(idx)}
                  onMouseLeave={() => setHoveredDay(null)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={hoveredDay === idx ? 5.5 : 4}
                    fill="#ffffff"
                    stroke="#059669"
                    strokeWidth="2.5"
                  />
                  <text
                    x={pt.x}
                    y={pt.y - 10}
                    textAnchor="middle"
                    className="fill-slate-700 text-[10px] font-semibold"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    {pt.pct}%
                  </text>
                  <text
                    x={pt.x}
                    y={chartH - 4}
                    textAnchor="middle"
                    className="fill-slate-500 text-[10px]"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    {pt.shortDate}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </div>
      </div>

      {/* Low Attendance Alert Panel */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>{t.dashboard.lowAttendanceTitle}</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {t.dashboard.lowAttendanceSub}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('reports')}
            className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap cursor-pointer self-start sm:self-auto"
          >
            {t.common.viewAll} →
          </button>
        </div>

        {lowAttendanceAlerts.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-slate-500">
            {t.dashboard.noAlerts}
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {lowAttendanceAlerts.map((item) => (
              <div
                key={item.student.id}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <StudentAvatar
                    name={item.student.name}
                    photoUrl={item.student.photoUrl}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {item.student.name}
                    </div>
                    <div className="text-xs text-slate-500 flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono-tabular">
                        {item.student.studentId}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {formatClassDisplay(
                          item.student.className,
                          item.student.section
                        )}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {t.common.rollLabel} {item.student.roll}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {item.consecutiveAbsences >= 3 && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs font-medium font-mono-tabular">
                      {item.consecutiveAbsences} {t.dashboard.consecutiveAbsences}
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-md border text-xs font-semibold font-mono-tabular ${
                      item.rate < lowAttendanceThreshold
                        ? 'bg-amber-50 border-amber-200 text-amber-800'
                        : 'bg-slate-50 border-slate-200 text-slate-700'
                    }`}
                  >
                    {item.rate}% {t.dashboard.overallRate}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
