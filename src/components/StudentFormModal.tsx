import { useState, type FormEvent } from 'react';
import { CreditCard, MessageCircle, RefreshCw, Upload, X } from 'lucide-react';
import { getEffectiveCatalog, getSectionsForClass } from '../constants/classes';
import { useApp } from '../contexts/AppContext';
import type { Student } from '../types/attendance';
import { StudentAvatar } from './StudentAvatar';

interface StudentFormModalProps {
  initialStudent?: Student | null;
  suggestedId: string;
  onClose: () => void;
  onSavedShowCard?: (student: Student) => void;
}

function resizeImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 240;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        const minDim = Math.min(img.width, img.height);
        const sx = (img.width - minDim) / 2;
        const sy = (img.height - minDim) / 2;
        ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function StudentFormModal({
  initialStudent,
  suggestedId,
  onClose,
  onSavedShowCard,
}: StudentFormModalProps) {
  const { t, students, settings, createOrUpdateStudent } = useApp();

  const effectiveCatalog = getEffectiveCatalog(settings.classCatalog);
  const catalogClassNames = effectiveCatalog.map((c) => c.className);
  const defaultClass = initialStudent?.className ?? catalogClassNames[0];
  const defaultSection =
    initialStudent?.section ??
    getSectionsForClass(defaultClass, settings.classCatalog)[0];

  const [studentId, setStudentId] = useState(
    initialStudent?.studentId ?? suggestedId
  );
  const [name, setName] = useState(initialStudent?.name ?? '');
  const [fatherName, setFatherName] = useState(
    initialStudent?.fatherName ?? ''
  );
  const [roll, setRoll] = useState(initialStudent?.roll ?? '');
  const [className, setClassName] = useState(defaultClass);
  const [section, setSection] = useState(defaultSection);
  const [guardianPhone, setGuardianPhone] = useState(
    initialStudent?.guardianPhone ?? ''
  );
  const [guardianWhatsApp, setGuardianWhatsApp] = useState(
    initialStudent?.guardianWhatsApp ?? ''
  );
  const [dob, setDob] = useState(initialStudent?.dob ?? '');
  const [bloodGroup, setBloodGroup] = useState(initialStudent?.bloodGroup ?? '');
  const [photoUrl, setPhotoUrl] = useState(initialStudent?.photoUrl ?? '');
  const [error, setError] = useState('');

  const availableClassOptions = catalogClassNames.includes(className)
    ? catalogClassNames
    : [className, ...catalogClassNames];

  const baseSections = getSectionsForClass(className, settings.classCatalog);
  const availableSectionOptions = baseSections.includes(section)
    ? baseSections
    : [section, ...baseSections];

  const handleClassChange = (nextClass: string) => {
    setClassName(nextClass);
    const validSections = getSectionsForClass(nextClass, settings.classCatalog);
    if (!validSections.includes(section)) {
      setSection(validSections[0]);
    }
  };

  const handleGenerateUniqueId = () => {
    const existingSet = new Set(students.map((s) => s.studentId.toUpperCase()));
    let num = students.length + 1;
    let candidate = `STD-2026-${String(num).padStart(3, '0')}`;
    while (existingSet.has(candidate)) {
      num += 1;
      candidate = `STD-2026-${String(num).padStart(3, '0')}`;
    }
    setStudentId(candidate);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const resized = await resizeImageToDataUrl(file);
      setPhotoUrl(resized);
    } catch {
      setError('Could not process selected image.');
    }
  };

  const saveRecord = (openCardAfter: boolean) => {
    setError('');
    try {
      const saved = createOrUpdateStudent(
        {
          studentId: studentId.trim(),
          name: name.trim(),
          fatherName: fatherName.trim(),
          roll: roll.trim(),
          className: className.trim(),
          section: section.trim(),
          guardianPhone: guardianPhone.trim(),
          guardianWhatsApp: guardianWhatsApp.trim() || undefined,
          dob: dob.trim() || undefined,
          bloodGroup: bloodGroup.trim() || undefined,
          photoUrl: photoUrl.trim(),
          active: true,
        },
        initialStudent?.id
      );
      onClose();
      if (openCardAfter && onSavedShowCard) {
        onSavedShowCard(saved);
      }
    } catch (err) {
      if (err instanceof Error && err.message === 'DUPLICATE_STUDENT_ID') {
        setError(t.students.duplicateIdError);
      } else {
        setError('Failed to save student record.');
      }
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    saveRecord(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-xl overflow-hidden my-4">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">
            {initialStudent ? t.students.editStudent : t.students.addStudent}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Photo Upload Row */}
          <div className="flex items-center gap-4">
            <StudentAvatar name={name || 'ST'} photoUrl={photoUrl} size="lg" />
            <div className="flex-1 space-y-2">
              <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-emerald-700" />
                <span>{t.students.uploadPhoto}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
              <input
                type="text"
                value={photoUrl.startsWith('data:') ? '' : photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                placeholder={t.students.orPhotoUrl}
                className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-medium text-slate-700">
                  {t.common.studentId} *
                </label>
                {!initialStudent && (
                  <button
                    type="button"
                    onClick={handleGenerateUniqueId}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>{t.students.generateNewId}</span>
                  </button>
                )}
              </div>
              <input
                type="text"
                required
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                placeholder="STD-2026-009"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.rollLabel} *
              </label>
              <input
                type="text"
                required
                value={roll}
                onChange={(e) => setRoll(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                placeholder="01"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.students.studentName} *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.fatherName} *
              </label>
              <input
                type="text"
                required
                value={fatherName}
                onChange={(e) => setFatherName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.classLabel} *
              </label>
              <select
                value={className}
                onChange={(e) => handleClassChange(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              >
                {availableClassOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.sectionLabel} *
              </label>
              <select
                value={section}
                onChange={(e) => setSection(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              >
                {availableSectionOptions.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.common.guardianPhone} *
              </label>
              <input
                type="tel"
                required
                value={guardianPhone}
                onChange={(e) => setGuardianPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                placeholder="+880 1711-000000"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 mb-1">
                <MessageCircle className="w-3.5 h-3.5 text-[#16a34a]" />
                <span>{t.common.guardianWhatsApp}</span>
              </label>
              <input
                type="tel"
                value={guardianWhatsApp}
                onChange={(e) => setGuardianWhatsApp(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#16a34a]/20 focus:border-[#16a34a]"
                placeholder="+880 1711-000000"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                {t.common.guardianWhatsAppHint}
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.students.dob}
              </label>
              <input
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.students.bloodGroup}
              </label>
              <select
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              >
                <option value="">--</option>
                {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg border border-emerald-700 bg-white hover:bg-emerald-50 text-emerald-800 text-xs font-semibold cursor-pointer"
            >
              {t.common.save}
            </button>
            {onSavedShowCard && (
              <button
                type="button"
                onClick={(e) => {
                  const form = e.currentTarget.form;
                  if (form && !form.reportValidity()) return;
                  saveRecord(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>{t.students.saveAndCreateCard}</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
