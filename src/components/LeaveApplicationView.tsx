import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Image as ImageIcon,
  Search,
  Send,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { formatClassDisplay, getEffectiveCatalog } from '../constants/classes';
import { useApp } from '../contexts/AppContext';
import type {
  LeaveApplication,
  LeaveApprovalStatus,
  LeaveSubmissionMode,
} from '../types/attendance';
import { getTodayDateStr } from '../utils/dateUtils';
import { StudentAvatar } from './StudentAvatar';

function resizeApplicationPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 1200;
        const maxH = 1600;
        const ratio = Math.min(maxW / img.width, maxH / img.height, 1);
        const w = Math.max(1, Math.round(img.width * ratio));
        const h = Math.max(1, Math.round(img.height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function getDayCount(fromDate: string, toDate: string): number {
  if (!fromDate) return 1;
  const start = new Date(`${fromDate}T00:00:00`);
  const end = new Date(`${(toDate || fromDate)}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 1;
  const diff = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(1, diff + 1);
}

export function LeaveApplicationView() {
  const {
    user,
    lang,
    t,
    students,
    leaveApplications,
    settings,
    createLeaveApplication,
    updateLeaveStatus,
    removeLeaveApplication,
  } = useApp();

  const isStudentUser = user?.role === 'student';

  const myStudentProfile = useMemo(() => {
    if (!isStudentUser || students.length === 0) return null;
    if (user?.studentId) {
      const matched = students.find(
        (s) => s.studentId.trim().toUpperCase() === user.studentId!.trim().toUpperCase()
      );
      if (matched) return matched;
    }
    return students[0];
  }, [isStudentUser, students, user?.studentId]);

  const activeStudents = useMemo(
    () => students.filter((s) => s.active),
    [students]
  );

  // Submission Form State
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    () => myStudentProfile?.studentId || activeStudents[0]?.studentId || ''
  );
  const [mode, setMode] = useState<LeaveSubmissionMode>('form');
  const [fromDate, setFromDate] = useState(getTodayDateStr());
  const [toDate, setToDate] = useState(getTodayDateStr());
  const [reasonType, setReasonType] = useState('sick');
  const [message, setMessage] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');

  // List Filter State
  const [statusFilter, setStatusFilter] = useState<'ALL' | LeaveApprovalStatus>('ALL');
  const [classFilter, setClassFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [previewApp, setPreviewApp] = useState<LeaveApplication | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const catalog = useMemo(
    () => getEffectiveCatalog(settings.classCatalog),
    [settings.classCatalog]
  );

  const effectiveStudent = useMemo(() => {
    if (isStudentUser) return myStudentProfile;
    return (
      activeStudents.find((s) => s.studentId === selectedStudentId) ||
      activeStudents[0] ||
      null
    );
  }, [isStudentUser, myStudentProfile, activeStudents, selectedStudentId]);

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeApplicationPhoto(file);
      setPhotoUrl(dataUrl);
      setFormError('');
    } catch {
      // ignore read failure
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    if (!effectiveStudent) return;
    if (mode === 'form' && !message.trim()) {
      setFormError(t.leave.messageRequiredError);
      return;
    }
    if (mode === 'photo' && !photoUrl.trim()) {
      setFormError(t.leave.photoRequiredError);
      return;
    }

    const safeTo = toDate && toDate >= fromDate ? toDate : fromDate;

    createLeaveApplication({
      studentId: effectiveStudent.studentId,
      studentName: effectiveStudent.name,
      className: effectiveStudent.className,
      section: effectiveStudent.section,
      roll: effectiveStudent.roll,
      mode,
      fromDate,
      toDate: safeTo,
      reasonType,
      message: message.trim(),
      guardianPhone: guardianPhone.trim() || effectiveStudent.guardianPhone,
      attachmentPhotoUrl: mode === 'photo' ? photoUrl.trim() : undefined,
    });

    setMessage('');
    setPhotoUrl('');
    setFormSuccess(t.leave.submittedSuccess);
    setTimeout(() => setFormSuccess(''), 3500);
  };

  const visibleApplications = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leaveApplications
      .filter((app) => {
        if (isStudentUser && myStudentProfile) {
          if (app.studentId !== myStudentProfile.studentId) return false;
        }
        if (statusFilter !== 'ALL' && app.status !== statusFilter) return false;
        if (classFilter !== 'ALL' && app.className !== classFilter) return false;
        if (
          q &&
          !app.studentName.toLowerCase().includes(q) &&
          !app.studentId.toLowerCase().includes(q) &&
          !app.roll.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [
    leaveApplications,
    isStudentUser,
    myStudentProfile,
    statusFilter,
    classFilter,
    search,
  ]);

  const getReasonLabel = (key: string): string => {
    if (key === 'sick') return t.leave.reasons.sick;
    if (key === 'family') return t.leave.reasons.family;
    if (key === 'travel') return t.leave.reasons.travel;
    return t.leave.reasons.other;
  };

  if (settings.leaveModuleEnabled === false) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
        <h1 className="text-xl font-bold text-slate-900">{t.leave.title}</h1>
        <p className="text-sm text-slate-600 mt-2">{t.leave.disabledNotice}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          {t.leave.title}
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Application Submission Card */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          {/* Mode Toggle: Fill Form vs Upload Photo */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setMode('form');
                setFormError('');
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'form'
                  ? 'bg-white text-emerald-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>{t.leave.modeForm}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('photo');
                setFormError('');
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'photo'
                  ? 'bg-white text-emerald-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{t.leave.modePhoto}</span>
            </button>
          </div>

          {/* Student Selector (if staff) or Student Info Badge (if student) */}
          {!isStudentUser ? (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.leave.selectStudent}
              </label>
              <select
                required
                value={effectiveStudent?.studentId ?? ''}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                {activeStudents.map((s) => (
                  <option key={s.id} value={s.studentId}>
                    {s.name} ({s.studentId}) · {formatClassDisplay(s.className, s.section)}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            effectiveStudent && (
              <div className="flex items-center gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200">
                <StudentAvatar
                  name={effectiveStudent.name}
                  photoUrl={effectiveStudent.photoUrl}
                  size="sm"
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate">
                    {effectiveStudent.name}
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono-tabular truncate">
                    {effectiveStudent.studentId} ·{' '}
                    {formatClassDisplay(
                      effectiveStudent.className,
                      effectiveStudent.section
                    )}{' '}
                    · {t.common.rollLabel} {effectiveStudent.roll}
                  </div>
                </div>
              </div>
            )
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.leave.fromDate}
              </label>
              <input
                type="date"
                required
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  if (toDate < e.target.value) setToDate(e.target.value);
                }}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.leave.toDate}
              </label>
              <input
                type="date"
                required
                min={fromDate}
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono-tabular"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.leave.reasonType}
              </label>
              <select
                value={reasonType}
                onChange={(e) => setReasonType(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="sick">{t.leave.reasons.sick}</option>
                <option value="family">{t.leave.reasons.family}</option>
                <option value="travel">{t.leave.reasons.travel}</option>
                <option value="other">{t.leave.reasons.other}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.leave.guardianPhone}
              </label>
              <input
                type="text"
                value={guardianPhone}
                onChange={(e) => setGuardianPhone(e.target.value)}
                placeholder={effectiveStudent?.guardianPhone || '+880 17XX-XXXXXX'}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono-tabular"
              />
            </div>
          </div>

          {mode === 'form' ? (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.leave.messageLabel}
              </label>
              <textarea
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={t.leave.messagePlaceholder}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>
          ) : (
            <div className="space-y-3">
              <label className="block text-xs font-medium text-slate-700">
                {t.leave.uploadPhotoLabel}
              </label>
              <div className="border border-dashed border-slate-300 rounded-xl p-4 bg-slate-50 text-center space-y-3">
                {photoUrl ? (
                  <div className="relative inline-block">
                    <img
                      src={photoUrl}
                      alt="Uploaded Leave Letter"
                      className="max-h-52 rounded-lg border border-slate-200 mx-auto object-contain bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setPhotoUrl('')}
                      className="absolute -top-2 -right-2 p-1 rounded-full bg-red-600 text-white shadow cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="py-4 text-xs text-slate-500">
                    <ImageIcon className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p>{t.leave.uploadPhotoHint}</p>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{t.students.uploadPhoto}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer">
                    <Camera className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Camera</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <input
                type="text"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={t.dailyCheck.otherPlaceholder}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
            </div>
          )}

          {formError && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {formError}
            </div>
          )}
          {formSuccess && (
            <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
              {formSuccess}
            </div>
          )}

          <button
            type="submit"
            disabled={!effectiveStudent}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{t.leave.submitBtn}</span>
          </button>

          {settings.autoMarkLeaveAttendance !== false && (
            <p className="text-[11px] text-slate-500 text-center">
              {t.leave.autoMarkedNote}
            </p>
          )}
        </form>

        {/* Right: Applications Queue / History */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-slate-900">
              {t.leave.applicationsList} ({visibleApplications.length})
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'ALL' | LeaveApprovalStatus)
                }
                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="ALL">{t.leave.allStatuses}</option>
                <option value="Pending">{t.leave.pending}</option>
                <option value="Approved">{t.leave.approved}</option>
                <option value="Rejected">{t.leave.rejected}</option>
              </select>

              {!isStudentUser && (
                <>
                  <select
                    value={classFilter}
                    onChange={(e) => setClassFilter(e.target.value)}
                    className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="ALL">{t.common.allClasses}</option>
                    {catalog.map((c) => (
                      <option key={c.className} value={c.className}>
                        {c.className}
                      </option>
                    ))}
                  </select>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={t.common.search}
                      className="pl-8 pr-2.5 py-1.5 text-xs border border-slate-200 rounded-lg w-40"
                    />
                  </div>
                </>
              )}
            </div>
          </div>

          {visibleApplications.length === 0 ? (
            <div className="px-5 py-12 text-center text-sm text-slate-500">
              {t.leave.noApplications}
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {visibleApplications.map((app) => {
                const days = getDayCount(app.fromDate, app.toDate);
                return (
                  <div key={app.id} className="p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">
                            {app.studentName}
                          </span>
                          <span className="text-xs font-mono-tabular text-slate-500">
                            {app.studentId}
                          </span>
                          <span className="text-xs text-slate-500">
                            · {formatClassDisplay(app.className, app.section)} ·{' '}
                            {t.common.rollLabel} {app.roll}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 mt-1 font-mono-tabular">
                          <span>
                            {app.fromDate} → {app.toDate} ({days} {t.leave.daysCount})
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{getReasonLabel(app.reasonType)}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {app.mode === 'photo' ? t.leave.modePhoto : t.leave.modeForm}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                        {app.status === 'Pending' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                            <Clock className="w-3.5 h-3.5" />
                            <span>{t.leave.pending}</span>
                          </span>
                        )}
                        {app.status === 'Approved' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{t.leave.approved}</span>
                          </span>
                        )}
                        {app.status === 'Rejected' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-red-50 border border-red-200 text-red-800 text-xs font-semibold">
                            <XCircle className="w-3.5 h-3.5" />
                            <span>{t.leave.rejected}</span>
                          </span>
                        )}

                        {!isStudentUser &&
                          (confirmDeleteId === app.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  removeLeaveApplication(app.id);
                                  if (previewApp?.id === app.id) {
                                    setPreviewApp(null);
                                  }
                                  setConfirmDeleteId(null);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer transition-colors"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>{lang === 'bn' ? 'নিশ্চিত' : 'Confirm'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold cursor-pointer transition-colors"
                              >
                                {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(app.id)}
                              title={lang === 'bn' ? 'ডিলিট করুন' : 'Delete application'}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-semibold cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>{lang === 'bn' ? 'ডিলিট' : 'Delete'}</span>
                            </button>
                          ))}
                      </div>
                    </div>

                    {app.message && (
                      <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200/80 rounded-lg px-3.5 py-2.5 leading-relaxed">
                        {app.message}
                      </p>
                    )}

                    {app.attachmentPhotoUrl && (
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setPreviewApp(app)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-emerald-700" />
                          <span>{t.leave.viewPhoto}</span>
                        </button>
                      </div>
                    )}

                    {app.reviewNote && (
                      <div className="text-xs text-slate-500">
                        <strong className="text-slate-700">{app.reviewedBy}:</strong>{' '}
                        {app.reviewNote}
                      </div>
                    )}

                    {!isStudentUser && app.status === 'Pending' && (
                      <div className="pt-1 flex flex-col sm:flex-row sm:items-center gap-2">
                        <input
                          type="text"
                          value={reviewNotes[app.id] ?? ''}
                          onChange={(e) =>
                            setReviewNotes((prev) => ({
                              ...prev,
                              [app.id]: e.target.value,
                            }))
                          }
                          placeholder={t.leave.reviewNotePlaceholder}
                          className="flex-1 px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                        />
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              updateLeaveStatus(
                                app.id,
                                'Approved',
                                reviewNotes[app.id] ?? ''
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{t.leave.approveBtn}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateLeaveStatus(
                                app.id,
                                'Rejected',
                                reviewNotes[app.id] ?? ''
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>{t.leave.rejectBtn}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Photo Preview Modal */}
      {previewApp && previewApp.attachmentPhotoUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
          onClick={() => setPreviewApp(null)}
        >
          <div
            className="bg-white rounded-xl max-w-2xl w-full p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <div className="text-sm font-bold text-slate-900">
                {previewApp.studentName} · {previewApp.fromDate} → {previewApp.toDate}
              </div>
              <button
                type="button"
                onClick={() => setPreviewApp(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewApp.attachmentPhotoUrl}
              alt={previewApp.studentName}
              className="max-h-[75vh] w-full object-contain rounded-lg bg-slate-50"
            />
          </div>
        </div>
      )}
    </div>
  );
}
