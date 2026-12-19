import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CreditCard,
  Download,
  FileCode2,
  FileDown,
  Loader2,
  MessageCircle,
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
import {
  buildWhatsAppUrl,
  getStudentWhatsAppNumber,
} from '../services/whatsappService';
import type { Student } from '../types/attendance';
import { StudentAvatar } from './StudentAvatar';
import { StudentFormModal } from './StudentFormModal';
import {
  CARDS_PER_A4_PAGE,
  chunkStudentsForA4,
  downloadA4SheetPsd,
  downloadIdCardPng,
  downloadIdCardsA4Pdf,
  downloadSingleIdCardPsd,
  StudentIdCard,
} from './StudentIdCard';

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
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [exportBusy, setExportBusy] = useState<string | null>(null);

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
    const a4Pages = chunkStudentsForA4(filteredStudents, CARDS_PER_A4_PAGE);
    const schoolDisplayName =
      lang === 'bn' ? settings.schoolNameBn || settings.schoolName : settings.schoolName;
    const sheetBaseName = `ID_Cards_A4_${classFilter === 'ALL' ? 'All_Classes' : classFilter}`;

    const handleDownloadAllPdf = async () => {
      setExportBusy('pdf-all');
      try {
        await downloadIdCardsA4Pdf(filteredStudents, settings, sheetBaseName);
      } finally {
        setExportBusy(null);
      }
    };

    const handleDownloadPagePsd = async (pageStudents: Student[], pageNumber: number) => {
      setExportBusy(`psd-page-${pageNumber}`);
      try {
        await downloadA4SheetPsd(
          pageStudents,
          settings,
          pageNumber,
          a4Pages.length,
          `${sheetBaseName}_Page`
        );
      } finally {
        setExportBusy(null);
      }
    };

    const handleDownloadAllPsd = async () => {
      setExportBusy('psd-all');
      try {
        for (let i = 0; i < a4Pages.length; i++) {
          await downloadA4SheetPsd(
            a4Pages[i],
            settings,
            i + 1,
            a4Pages.length,
            `${sheetBaseName}_Page`
          );
        }
      } finally {
        setExportBusy(null);
      }
    };

    return (
      <div ref={bulkPrintRef} className="space-y-6">
        <div className="no-print flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white border border-slate-200 rounded-xl p-4">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              {t.students.bulkPrintTitle}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {t.students.selectClassPrompt}{' '}
              <span className="font-semibold text-slate-800">
                {classFilter === 'ALL' ? t.common.allClasses : classFilter}
              </span>{' '}
              ({filteredStudents.length}) ·{' '}
              <span className="font-semibold text-emerald-800">
                {lang === 'bn'
                  ? `প্রতি A4 পেজে ৩টি কার্ড · মোট ${a4Pages.length} পেজ`
                  : `3 cards per A4 page · ${a4Pages.length} page(s)`}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setBulkPrintMode(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{t.students.backToDirectory}</span>
            </button>

            <button
              type="button"
              disabled={exportBusy !== null || filteredStudents.length === 0}
              onClick={handleDownloadAllPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-800 cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {exportBusy === 'pdf-all' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileDown className="w-3.5 h-3.5" />
              )}
              <span>
                {lang === 'bn' ? 'PDF ডাউনলোড (A4)' : 'Download PDF (A4)'}
              </span>
            </button>

            <button
              type="button"
              disabled={exportBusy !== null || filteredStudents.length === 0}
              onClick={handleDownloadAllPsd}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-xs font-semibold text-sky-800 cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {exportBusy === 'psd-all' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileCode2 className="w-3.5 h-3.5" />
              )}
              <span>
                {a4Pages.length > 1
                  ? lang === 'bn'
                    ? `PSD ডাউনলোড (${a4Pages.length} পেজ)`
                    : `Download PSD (${a4Pages.length} Pages)`
                  : lang === 'bn'
                    ? 'PSD ডাউনলোড (A4)'
                    : 'Download PSD (A4)'}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                requestPrint({
                  title: `${t.students.bulkPrintTitle} (${classFilter === 'ALL' ? t.common.allClasses : classFilter})`,
                  fileName: sheetBaseName,
                  element: bulkPrintRef.current,
                  orientation: 'portrait',
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'A4 প্রিন্ট করুন' : 'Print A4 Sheets'}</span>
            </button>
          </div>
        </div>

        {/* Exact A4 Pages (3 ID Cards per A4 paper, 54×86mm CR80) */}
        <div className="space-y-8 overflow-x-auto pb-4">
          {a4Pages.map((pageStudents, pageIdx) => {
            const pageNum = pageIdx + 1;
            const isPsdBusy = exportBusy === `psd-page-${pageNum}`;
            return (
              <div key={pageNum} className="flex flex-col items-center gap-2">
                {a4Pages.length > 1 && (
                  <div className="no-print w-full max-w-[210mm] flex items-center justify-between px-1">
                    <span className="text-xs font-semibold text-slate-600">
                      {lang === 'bn'
                        ? `A4 পেজ ${pageNum} / ${a4Pages.length} (${pageStudents.length}টি আইডি কার্ড)`
                        : `A4 Page ${pageNum} / ${a4Pages.length} (${pageStudents.length} ID cards)`}
                    </span>
                    <button
                      type="button"
                      disabled={exportBusy !== null}
                      onClick={() => handleDownloadPagePsd(pageStudents, pageNum)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-sky-200 bg-sky-50 hover:bg-sky-100 text-[11px] font-semibold text-sky-800 cursor-pointer disabled:opacity-60"
                    >
                      {isPsdBusy ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <FileCode2 className="w-3 h-3" />
                      )}
                      <span>
                        {lang === 'bn' ? `পেজ ${pageNum} PSD` : `Page ${pageNum} PSD`}
                      </span>
                    </button>
                  </div>
                )}

                <div
                  className="a4-id-sheet print-exact relative bg-white border border-slate-300 shadow-md rounded-sm flex flex-col justify-between items-center shrink-0"
                  style={{ width: '210mm', minHeight: '297mm', padding: '6mm 10mm' }}
                >
                  {/* Subtle Page Header */}
                  <div className="w-full flex items-center justify-between text-[7.5px] font-medium text-slate-500 pb-0.5">
                    <span className="truncate max-w-[120mm]">{schoolDisplayName}</span>
                    <span className="font-mono-tabular whitespace-nowrap">
                      A4 • Page {pageNum}/{a4Pages.length} • 3 Cards / Page (54×86mm)
                    </span>
                  </div>

                  {/* 3 Cards vertically centered */}
                  <div
                    className="flex-1 flex flex-col items-center justify-center w-full"
                    style={{ gap: '2.5mm' }}
                  >
                    {pageStudents.map((stu) => (
                      <StudentIdCard
                        key={stu.id}
                        student={stu}
                        settings={settings}
                        lang={lang}
                        printSize="cr80"
                      />
                    ))}
                  </div>

                  <div className="h-[1mm]" />
                </div>
              </div>
            );
          })}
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
                <tr className="border-b border-[#46a8bf] bg-[#5bbed5] text-xs font-semibold text-slate-900 print-exact">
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
                      <div className="flex items-center gap-2">
                        <div>
                          <div>{stu.guardianPhone}</div>
                          {stu.guardianWhatsApp &&
                            stu.guardianWhatsApp.trim() !== stu.guardianPhone.trim() && (
                              <div className="text-[11px] text-[#15803d] flex items-center gap-1 mt-0.5">
                                <MessageCircle className="w-3 h-3 shrink-0" />
                                <span>{stu.guardianWhatsApp}</span>
                              </div>
                            )}
                        </div>
                        {(() => {
                          const waUrl = buildWhatsAppUrl(
                            getStudentWhatsAppNumber(stu)
                          );
                          return waUrl ? (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={t.common.sendWhatsApp}
                              className="p-1.5 rounded-lg border border-[#16a34a]/30 bg-[#16a34a]/10 hover:bg-[#16a34a] text-[#15803d] hover:text-white transition-colors shrink-0"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </a>
                          ) : null;
                        })()}
                      </div>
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

            <div className="no-print px-5 py-4 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2 bg-white">
              <button
                type="button"
                onClick={() =>
                  downloadIdCardPng(previewStudent, settings, lang)
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-emerald-700" />
                <span>PNG</span>
              </button>
              <button
                type="button"
                disabled={exportBusy !== null}
                onClick={async () => {
                  setExportBusy('single-pdf');
                  try {
                    await downloadIdCardsA4Pdf(
                      [previewStudent],
                      settings,
                      `${previewStudent.studentId}_ID_Card_A4`
                    );
                  } finally {
                    setExportBusy(null);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-800 cursor-pointer disabled:opacity-60"
              >
                {exportBusy === 'single-pdf' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileDown className="w-3.5 h-3.5" />
                )}
                <span>{lang === 'bn' ? 'PDF (A4)' : 'PDF (A4)'}</span>
              </button>
              <button
                type="button"
                disabled={exportBusy !== null}
                onClick={async () => {
                  setExportBusy('single-psd');
                  try {
                    await downloadSingleIdCardPsd(previewStudent, settings);
                  } finally {
                    setExportBusy(null);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-xs font-semibold text-sky-800 cursor-pointer disabled:opacity-60"
              >
                {exportBusy === 'single-psd' ? (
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
