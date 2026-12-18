import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CreditCard,
  Download,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatClassDisplay,
  getEffectiveCatalog,
} from '../constants/classes';
import { useApp } from '../contexts/AppContext';
import type { Student } from '../types/attendance';
import { StudentAvatar } from './StudentAvatar';
import { StudentFormModal } from './StudentFormModal';
import { downloadIdCardPng, StudentIdCard } from './StudentIdCard';

export function StudentsView() {
  const { t, lang, user, students, settings, removeStudent, requestPrint } = useApp();
  const bulkPrintRef = useRef<HTMLDivElement | null>(null);
  const singleCardPrintRef = useRef<HTMLDivElement | null>(null);

  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [sectionFilter, setSectionFilter] = useState('ALL');

  const [formOpen, setFormOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [previewStudent, setPreviewStudent] = useState<Student | null>(null);
  const [bulkPrintMode, setBulkPrintMode] = useState(false);
  const [showGuide, setShowGuide] = useState(true);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const isAdmin = user?.role === 'admin';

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

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => {
        if (classFilter !== 'ALL' && s.className !== classFilter) return false;
        if (sectionFilter !== 'ALL' && s.section !== sectionFilter) return false;
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.studentId.toLowerCase().includes(q) ||
          s.roll.toLowerCase().includes(q) ||
          s.fatherName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) =>
        a.className.localeCompare(b.className, undefined, { numeric: true }) ||
        a.roll.localeCompare(b.roll, undefined, { numeric: true })
      );
  }, [students, search, classFilter, sectionFilter]);

  const suggestedNextId = useMemo(() => {
    const existingSet = new Set(students.map((s) => s.studentId.toUpperCase()));
    let num = students.length + 1;
    let candidate = `STD-2026-${String(num).padStart(3, '0')}`;
    while (existingSet.has(candidate)) {
      num += 1;
      candidate = `STD-2026-${String(num).padStart(3, '0')}`;
    }
    return candidate;
  }, [students]);

  const handleConfirmDelete = (studentId: string) => {
    removeStudent(studentId);
    setPendingDeleteId(null);
  };

  if (bulkPrintMode) {
    return (
      <div ref={bulkPrintRef} className="space-y-6">
        <div className="no-print flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white border border-slate-200 rounded-xl p-4">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              {t.students.bulkPrintTitle}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {t.students.selectClassPrompt}{' '}
              <span className="font-semibold text-slate-800">
                {classFilter === 'ALL' ? t.common.allClasses : classFilter}
              </span>{' '}
              ({filteredStudents.length})
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setBulkPrintMode(false)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{t.students.backToDirectory}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                requestPrint({
                  title: `${t.students.bulkPrintTitle} (${classFilter === 'ALL' ? t.common.allClasses : classFilter})`,
                  fileName: `student_id_cards_${classFilter}`,
                  element: bulkPrintRef.current,
                  orientation: 'portrait',
                })
              }
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t.common.print}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-8 justify-items-center">
          {filteredStudents.map((stu) => (
            <StudentIdCard
              key={stu.id}
              student={stu}
              settings={settings}
              lang={lang}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <>
    <div className={`space-y-6 ${previewStudent ? 'no-print' : ''}`}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            {t.students.title}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">{t.students.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap ${
              showGuide
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>{t.students.guideToggle}</span>
          </button>
          {filteredStudents.length > 0 && (
            <button
              type="button"
              onClick={() => setBulkPrintMode(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 text-slate-600" />
              <span>{t.students.printClassIds}</span>
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setEditingStudent(null);
                setFormOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.students.addStudent}</span>
            </button>
          )}
        </div>
      </div>

      {/* Step-by-Step Guide Panel */}
      {showGuide && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {t.students.guideTitle}
              </h2>
              {!isAdmin && (
                <p className="text-xs text-amber-700 mt-1">
                  {t.students.teacherAddNote}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              aria-label={t.common.close}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1.5">
              <div className="text-xs font-bold text-emerald-800">
                {t.students.guideStep1Title}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {t.students.guideStep1Desc}
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1.5">
              <div className="text-xs font-bold text-emerald-800">
                {t.students.guideStep2Title}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {t.students.guideStep2Desc}
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1.5">
              <div className="text-xs font-bold text-emerald-800">
                {t.students.guideStep3Title}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {t.students.guideStep3Desc}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Filters Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.common.search}
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
          />
        </div>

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
      </div>

      {/* Directory Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredStudents.length === 0 ? (
          <div className="px-6 py-14 text-center text-sm text-slate-500">
            {t.common.noData}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">{t.common.studentId}</th>
                  <th className="py-3 px-4">{t.students.studentName}</th>
                  <th className="py-3 px-4">{t.common.classLabel}</th>
                  <th className="py-3 px-4">{t.common.rollLabel}</th>
                  <th className="py-3 px-4">{t.common.guardianPhone}</th>
                  <th className="py-3 px-4 text-right">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredStudents.map((stu) => (
                  <tr
                    key={stu.id}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono-tabular text-xs font-semibold text-emerald-800 whitespace-nowrap">
                      {stu.studentId}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <StudentAvatar
                          name={stu.name}
                          photoUrl={stu.photoUrl}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">
                            {stu.name}
                          </div>
                          <div className="text-xs text-slate-500 truncate">
                            {stu.fatherName}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                      {formatClassDisplay(stu.className, stu.section)}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-slate-700 whitespace-nowrap">
                      {stu.roll}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-slate-600 whitespace-nowrap">
                      {stu.guardianPhone}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewStudent(stu)}
                          title={t.students.idCardTitle}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                        >
                          <CreditCard className="w-3.5 h-3.5 text-emerald-700" />
                          <span>ID Card</span>
                        </button>
                        {isAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingStudent(stu);
                                setFormOpen(true);
                              }}
                              title={t.common.edit}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            {pendingDeleteId === stu.id ? (
                              <span className="inline-flex items-center gap-1 ml-1">
                                <button
                                  type="button"
                                  onClick={() => handleConfirmDelete(stu.id)}
                                  className="px-2 py-1 rounded bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  {t.common.delete}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPendingDeleteId(null)}
                                  className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[11px] font-semibold cursor-pointer"
                                >
                                  {t.common.cancel}
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setPendingDeleteId(stu.id)}
                                title={t.common.delete}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {formOpen && (
        <StudentFormModal
          initialStudent={editingStudent}
          suggestedId={suggestedNextId}
          onClose={() => setFormOpen(false)}
          onSavedShowCard={(savedStu) => setPreviewStudent(savedStu)}
        />
      )}

    </div>

      {/* Individual ID Card Preview, Download & Print Modal */}
      {previewStudent && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl shadow-xl overflow-hidden my-4 print:border-0 print:shadow-none print:my-0">
            <div className="no-print px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {t.students.idCardTitle}
              </h3>
              <button
                type="button"
                onClick={() => setPreviewStudent(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              ref={singleCardPrintRef}
              className="p-6 bg-slate-50 print:bg-white flex flex-col items-center"
            >
              <StudentIdCard
                student={previewStudent}
                settings={settings}
                lang={lang}
              />
              <p className="no-print text-xs text-slate-500 text-center mt-4 max-w-xs">
                {t.students.idCardHint}
              </p>
            </div>

            <div className="no-print px-5 py-4 border-t border-slate-200 flex items-center justify-end gap-2.5 bg-white">
              <button
                type="button"
                onClick={() =>
                  downloadIdCardPng(previewStudent, settings, lang)
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-emerald-700" />
                <span>{t.common.download}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  requestPrint({
                    title: `${previewStudent.name} — ${t.students.idCardTitle}`,
                    fileName: `id_card_${previewStudent.studentId}`,
                    element: singleCardPrintRef.current,
                    orientation: 'portrait',
                  })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{t.common.print}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
