import { CheckCircle2, Clock, FileCheck2, XCircle } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import type { AttendanceStatus } from '../types/attendance';

interface StatusBadgeProps {
  status: AttendanceStatus;
  compact?: boolean;
}

export function StatusBadge({ status, compact = false }: StatusBadgeProps) {
  const { t } = useApp();

  const styles: Record<AttendanceStatus, string> = {
    Present: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Late: 'bg-amber-50 text-amber-700 border-amber-200',
    Absent: 'bg-red-50 text-red-700 border-red-200',
    Leave: 'bg-sky-50 text-sky-700 border-sky-200',
  };

  const Icon =
    status === 'Present'
      ? CheckCircle2
      : status === 'Late'
        ? Clock
        : status === 'Absent'
          ? XCircle
          : FileCheck2;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border font-medium whitespace-nowrap shrink-0 ${
        compact ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'
      } ${styles[status]}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{t.statuses[status]}</span>
    </span>
  );
}
