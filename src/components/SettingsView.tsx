import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  Banknote,
  Calendar,
  CheckSquare,
  Download,
  FileJson,
  FileText,
  Image as ImageIcon,
  Layers,
  Mail,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { SCHOOL_CREST_URL } from '../constants/assets';
import { CLASS_CATALOG, getEffectiveCatalog } from '../constants/classes';
import {
  DEFAULT_PERMISSIONS_BY_ROLE,
  getPermissionOptionsForRole,
} from '../constants/permissions';
import { useApp } from '../contexts/AppContext';
import {
  DEFAULT_DAILY_CHECK_ITEMS,
  parseBackupJson,
} from '../services/storageService';
import type {
  ActiveTab,
  ClassGroupConfig,
  DailyCheckItemConfig,
  FullBackupPayload,
  UserRole,
} from '../types/attendance';

const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const OVERLAY_STEPS = [0, 15, 30, 45, 60, 75] as const;

function resizeImageFile(
  file: File,
  maxWidth: number,
  maxHeight: number,
  quality = 0.82
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const ratio = Math.min(maxWidth / img.width, maxHeight / img.height, 1);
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
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function SettingsView() {
  const {
    t,
    lang,
    user,
    students,
    attendance,
    dailyChecks,
    leaveApplications,
    fineAdjustments,
    settings,
    accounts,
    updateSchoolSettings,
    createStaffAccount,
    updateStaffAccount,
    removeStaffAccount,
    resetAttendanceLogs,
    resetAllData,
    factoryResetEverything,
    exportBackupPayload,
    restoreBackup,
    connectNewGmail,
    connectGoogleAccountPopup,
    resetFineLedger,
  } = useApp();

  const [tab, setTab] = useState<
    | 'branding'
    | 'general'
    | 'modules'
    | 'classes'
    | 'holidays'
    | 'staff'
    | 'backup'
  >('branding');

  // Branding & Background states
  const [schoolName, setSchoolName] = useState(settings.schoolName);
  const [schoolNameBn, setSchoolNameBn] = useState(settings.schoolNameBn);
  const [appTitleEn, setAppTitleEn] = useState(
    settings.appTitleEn ?? 'Smart School Attendance'
  );
  const [appTitleBn, setAppTitleBn] = useState(
    settings.appTitleBn ?? 'স্মার্ট স্কুল উপস্থিতি'
  );
  const [academicSession, setAcademicSession] = useState(
    settings.academicSession ?? '2026'
  );
  const [schoolAddress, setSchoolAddress] = useState(settings.schoolAddress);
  const [schoolEmail, setSchoolEmail] = useState(
    settings.schoolEmail ?? 'info@dhakamodel.edu.bd'
  );
  const [schoolLogoUrl, setSchoolLogoUrl] = useState(
    settings.schoolLogoUrl ?? ''
  );
  const [loginBackgroundUrl, setLoginBackgroundUrl] = useState(
    settings.loginBackgroundUrl ?? ''
  );
  const [loginOverlayOpacity, setLoginOverlayOpacity] = useState(
    settings.loginOverlayOpacity ?? 45
  );

  // Timing & Rules states
  const [lateThresholdTime, setLateThresholdTime] = useState(
    settings.lateThresholdTime
  );
  const [latePenaltyThreshold, setLatePenaltyThreshold] = useState(
    settings.latePenaltyThreshold ?? 3
  );
  const [lowAttendanceThreshold, setLowAttendanceThreshold] = useState(
    settings.lowAttendanceThreshold ?? 75
  );

  // Classes & Departments state
  const [classCatalog, setClassCatalog] = useState<ClassGroupConfig[]>(() =>
    getEffectiveCatalog(settings.classCatalog)
  );
  const [newClassName, setNewClassName] = useState('');
  const [newClassSections, setNewClassSections] = useState('');

  // Holidays states
  const [weeklyHolidays, setWeeklyHolidays] = useState<string[]>(
    settings.weeklyHolidays
  );
  const [holidays, setHolidays] = useState(settings.holidays);
  const [newHolidayDate, setNewHolidayDate] = useState('');
  const [newHolidayTitle, setNewHolidayTitle] = useState('');

  // Users states
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffRole, setStaffRole] = useState<UserRole>('teacher');
  const [staffPermissions, setStaffPermissions] = useState<ActiveTab[]>(
    DEFAULT_PERMISSIONS_BY_ROLE.teacher
  );
  const [linkedStudentId, setLinkedStudentId] = useState('');
  const [staffError, setStaffError] = useState('');
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [editAccRole, setEditAccRole] = useState<UserRole>('teacher');
  const [editAccPermissions, setEditAccPermissions] = useState<ActiveTab[]>([]);

  // Backup, Restore, Gmail & Reset states
  const [newGmailInput, setNewGmailInput] = useState(
    settings.connectedGmail || ''
  );
  const [gmailAdminName, setGmailAdminName] = useState('');
  const [gmailAdminPassword, setGmailAdminPassword] = useState('');
  const [linkGmailAsAdmin, setLinkGmailAsAdmin] = useState(true);
  const [updateSchoolEmailToo, setUpdateSchoolEmailToo] = useState(true);
  const [gmailNotice, setGmailNotice] = useState('');
  const [gmailError, setGmailError] = useState('');
  const [googleAuthBusy, setGoogleAuthBusy] = useState(false);

  const [pendingBackup, setPendingBackup] = useState<FullBackupPayload | null>(
    null
  );
  const [backupFileName, setBackupFileName] = useState('');
  const [backupError, setBackupError] = useState('');
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [confirmResetStep, setConfirmResetStep] = useState<
    null | 'attendance' | 'allData' | 'factory'
  >(null);
  const [resetBusy, setResetBusy] = useState(false);

  // Modules (Daily Check, Leave, Fine Taka) states
  const [dailyCheckEnabled, setDailyCheckEnabled] = useState(
    settings.dailyCheckEnabled !== false
  );
  const [dailyCheckItems, setDailyCheckItems] = useState<DailyCheckItemConfig[]>(
    () =>
      settings.dailyCheckItems && settings.dailyCheckItems.length > 0
        ? settings.dailyCheckItems
        : DEFAULT_DAILY_CHECK_ITEMS
  );
  const [newCheckItemEn, setNewCheckItemEn] = useState('');
  const [newCheckItemBn, setNewCheckItemBn] = useState('');
  const [leaveModuleEnabled, setLeaveModuleEnabled] = useState(
    settings.leaveModuleEnabled !== false
  );
  const [autoMarkLeaveAttendance, setAutoMarkLeaveAttendance] = useState(
    settings.autoMarkLeaveAttendance !== false
  );
  const [fineModuleEnabled, setFineModuleEnabled] = useState(
    settings.fineModuleEnabled !== false
  );
  const [finePerAbsentDay, setFinePerAbsentDay] = useState(
    settings.finePerAbsentDay ?? 300
  );
  const [fineCurrencySymbol, setFineCurrencySymbol] = useState(
    settings.fineCurrencySymbol || '৳'
  );
  const [includeLatePenaltyInFine, setIncludeLatePenaltyInFine] = useState(
    settings.includeLatePenaltyInFine !== false
  );

  const [savedBanner, setSavedBanner] = useState('');
  const [confirmClearFine, setConfirmClearFine] = useState(false);

  const showSaved = (msg: string) => {
    setSavedBanner(msg);
    setTimeout(() => setSavedBanner(''), 3000);
  };

  const handleSaveBranding = (e: FormEvent) => {
    e.preventDefault();
    updateSchoolSettings({
      ...settings,
      schoolName: schoolName.trim(),
      schoolNameBn: schoolNameBn.trim(),
      appTitleEn: appTitleEn.trim(),
      appTitleBn: appTitleBn.trim(),
      academicSession: academicSession.trim() || '2026',
      schoolAddress: schoolAddress.trim(),
      schoolEmail: schoolEmail.trim(),
      schoolLogoUrl: schoolLogoUrl.trim(),
      loginBackgroundUrl: loginBackgroundUrl.trim(),
      loginOverlayOpacity,
      applyBackgroundToApp: false,
    });
    showSaved(t.settings.savedSuccess);
  };

  const handleBgUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImageFile(file, 1440, 960, 0.8);
      setLoginBackgroundUrl(dataUrl);
      updateSchoolSettings({
        ...settings,
        loginBackgroundUrl: dataUrl,
        loginOverlayOpacity,
        applyBackgroundToApp: false,
      });
      showSaved(t.settings.savedSuccess);
    } catch {
      // ignore read failure
    }
  };

  const handleLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImageFile(file, 256, 256, 0.86);
      setSchoolLogoUrl(dataUrl);
      updateSchoolSettings({
        ...settings,
        schoolLogoUrl: dataUrl,
      });
      showSaved(t.settings.savedSuccess);
    } catch {
      // ignore read failure
    }
  };

  const handleSaveGeneral = (e: FormEvent) => {
    e.preventDefault();
    const safeLatePenalty = Math.max(1, Math.min(30, Number(latePenaltyThreshold) || 3));
    const safeLowThreshold = Math.max(10, Math.min(100, Number(lowAttendanceThreshold) || 75));
    setLatePenaltyThreshold(safeLatePenalty);
    setLowAttendanceThreshold(safeLowThreshold);

    updateSchoolSettings({
      ...settings,
      lateThresholdTime,
      latePenaltyThreshold: safeLatePenalty,
      lowAttendanceThreshold: safeLowThreshold,
    });
    showSaved(t.settings.savedSuccess);
  };

  const handleAddClassGroup = (e: FormEvent) => {
    e.preventDefault();
    const clsName = newClassName.trim();
    if (!clsName) return;
    const secs = newClassSections
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const finalSections = secs.length > 0 ? secs : ['এ'];

    const existingIdx = classCatalog.findIndex((c) => c.className === clsName);
    let nextCatalog: ClassGroupConfig[];
    if (existingIdx >= 0) {
      nextCatalog = classCatalog.map((item, idx) =>
        idx === existingIdx
          ? {
              ...item,
              sections: Array.from(new Set([...item.sections, ...finalSections])),
            }
          : item
      );
    } else {
      nextCatalog = [...classCatalog, { className: clsName, sections: finalSections }];
    }
    setClassCatalog(nextCatalog);
    updateSchoolSettings({ ...settings, classCatalog: nextCatalog });
    setNewClassName('');
    setNewClassSections('');
    showSaved(t.settings.savedSuccess);
  };

  const handleUpdateClassSections = (idx: number, rawSections: string) => {
    const parsed = rawSections
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const nextCatalog = classCatalog.map((c, i) =>
      i === idx ? { ...c, sections: parsed.length > 0 ? parsed : c.sections } : c
    );
    setClassCatalog(nextCatalog);
    updateSchoolSettings({ ...settings, classCatalog: nextCatalog });
  };

  const handleRemoveClassGroup = (idx: number) => {
    if (classCatalog.length <= 1) return;
    const nextCatalog = classCatalog.filter((_, i) => i !== idx);
    setClassCatalog(nextCatalog);
    updateSchoolSettings({ ...settings, classCatalog: nextCatalog });
    showSaved(t.settings.savedSuccess);
  };

  const handleResetClasses = () => {
    setClassCatalog(CLASS_CATALOG);
    updateSchoolSettings({ ...settings, classCatalog: CLASS_CATALOG });
    showSaved(t.settings.savedSuccess);
  };

  const toggleWeekday = (day: string) => {
    setWeeklyHolidays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handleAddHoliday = (e: FormEvent) => {
    e.preventDefault();
    if (!newHolidayDate || !newHolidayTitle.trim()) return;
    const nextHolidays = [
      ...holidays.filter((h) => h.date !== newHolidayDate),
      { date: newHolidayDate, title: newHolidayTitle.trim() },
    ].sort((a, b) => a.date.localeCompare(b.date));
    setHolidays(nextHolidays);
    updateSchoolSettings({
      ...settings,
      holidays: nextHolidays,
      weeklyHolidays,
    });
    setNewHolidayDate('');
    setNewHolidayTitle('');
    showSaved(t.settings.savedSuccess);
  };

  const handleRemoveHoliday = (dateStr: string) => {
    const nextHolidays = holidays.filter((h) => h.date !== dateStr);
    setHolidays(nextHolidays);
    updateSchoolSettings({
      ...settings,
      holidays: nextHolidays,
    });
  };

  const handleStaffRoleChange = (nextRole: UserRole) => {
    setStaffRole(nextRole);
    setStaffPermissions([...DEFAULT_PERMISSIONS_BY_ROLE[nextRole]]);
  };

  const toggleStaffPermission = (tabId: ActiveTab) => {
    setStaffPermissions((prev) =>
      prev.includes(tabId) ? prev.filter((id) => id !== tabId) : [...prev, tabId]
    );
  };

  const startEditingAccount = (acc: (typeof accounts)[number]) => {
    setEditingAccountId(acc.id);
    setEditAccRole(acc.role);
    setEditAccPermissions(
      Array.isArray(acc.permissions)
        ? [...acc.permissions]
        : [...DEFAULT_PERMISSIONS_BY_ROLE[acc.role]]
    );
  };

  const toggleEditAccountPermission = (tabId: ActiveTab) => {
    setEditAccPermissions((prev) =>
      prev.includes(tabId) ? prev.filter((id) => id !== tabId) : [...prev, tabId]
    );
  };

  const handleSaveAccountAccess = (accId: string) => {
    setStaffError('');
    if (editAccPermissions.length === 0) {
      setStaffError(
        lang === 'bn'
          ? 'কমপক্ষে একটি অ্যাক্সেস নির্বাচন করুন।'
          : 'Select at least one access permission.'
      );
      return;
    }
    try {
      updateStaffAccount(accId, {
        role: editAccRole,
        permissions: editAccPermissions,
      });
      setEditingAccountId(null);
      showSaved(t.settings.savedSuccess);
    } catch (err) {
      setStaffError(err instanceof Error ? err.message : 'Failed to update access');
    }
  };

  const handleCreateStaff = (e: FormEvent) => {
    e.preventDefault();
    setStaffError('');
    if (staffPermissions.length === 0) {
      setStaffError(
        lang === 'bn'
          ? 'ইউজারকে কমপক্ষে একটি অ্যাক্সেস দিন।'
          : 'Select at least one access permission for this user.'
      );
      return;
    }
    if (staffRole === 'student' && !linkedStudentId.trim()) {
      setStaffError(
        lang === 'bn'
          ? 'শিক্ষার্থীর জন্য আইডি নম্বর (Student ID) অবশ্যই দিন।'
          : 'Please enter a Student ID for the student account.'
      );
      return;
    }
    try {
      createStaffAccount({
        name: staffName.trim(),
        email: staffEmail.trim(),
        password: staffPassword,
        role: staffRole,
        studentId:
          staffRole === 'student' && linkedStudentId.trim()
            ? linkedStudentId.trim().toUpperCase()
            : undefined,
        permissions: staffPermissions,
      });
      setStaffName('');
      setStaffEmail('');
      setStaffPassword('');
      setLinkedStudentId('');
      setStaffPermissions([...DEFAULT_PERMISSIONS_BY_ROLE[staffRole]]);
      showSaved(t.settings.savedSuccess);
    } catch (err) {
      setStaffError(err instanceof Error ? err.message : 'Failed to add account');
    }
  };

  const handleSaveModules = (e: FormEvent) => {
    e.preventDefault();
    const safeFine = Math.max(0, Number(finePerAbsentDay) || 0);
    setFinePerAbsentDay(safeFine);
    updateSchoolSettings({
      ...settings,
      dailyCheckEnabled,
      dailyCheckItems,
      leaveModuleEnabled,
      autoMarkLeaveAttendance,
      fineModuleEnabled,
      finePerAbsentDay: safeFine,
      fineCurrencySymbol: fineCurrencySymbol.trim() || '৳',
      includeLatePenaltyInFine,
    });
    showSaved(t.settings.savedSuccess);
  };

  const handleAddDailyCheckItem = () => {
    const en = newCheckItemEn.trim();
    const bn = newCheckItemBn.trim() || en;
    if (!en && !bn) return;
    const newItem: DailyCheckItemConfig = {
      id: `item_${Date.now()}`,
      labelEn: en || bn,
      labelBn: bn,
      enabled: true,
    };
    const next = [...dailyCheckItems, newItem];
    setDailyCheckItems(next);
    updateSchoolSettings({ ...settings, dailyCheckItems: next });
    setNewCheckItemEn('');
    setNewCheckItemBn('');
    showSaved(t.settings.savedSuccess);
  };

  const handleToggleDailyCheckItem = (id: string) => {
    const next = dailyCheckItems.map((item) =>
      item.id === id ? { ...item, enabled: !item.enabled } : item
    );
    setDailyCheckItems(next);
    updateSchoolSettings({ ...settings, dailyCheckItems: next });
  };

  const handleUpdateDailyCheckLabel = (
    id: string,
    field: 'labelEn' | 'labelBn',
    value: string
  ) => {
    const next = dailyCheckItems.map((item) =>
      item.id === id ? { ...item, [field]: value } : item
    );
    setDailyCheckItems(next);
  };

  const handleRemoveDailyCheckItem = (id: string) => {
    if (dailyCheckItems.length <= 1) return;
    const next = dailyCheckItems.filter((item) => item.id !== id);
    setDailyCheckItems(next);
    updateSchoolSettings({ ...settings, dailyCheckItems: next });
    showSaved(t.settings.savedSuccess);
  };

  const handleResetDailyCheckItems = () => {
    setDailyCheckItems(DEFAULT_DAILY_CHECK_ITEMS);
    updateSchoolSettings({
      ...settings,
      dailyCheckItems: DEFAULT_DAILY_CHECK_ITEMS,
    });
    showSaved(t.settings.savedSuccess);
  };

  const handleDownloadBackup = () => {
    const payload = exportBackupPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `smart-school-backup-${dateStamp}.json`;
    link.click();
    URL.revokeObjectURL(url);
    showSaved(
      lang === 'bn'
        ? 'সম্পূর্ণ ডাটার ব্যাকআপ ফাইল ডাউনলোড হয়েছে।'
        : 'Full database backup downloaded.'
    );
  };

  const handleBackupFileSelected = async (
    e: ChangeEvent<HTMLInputElement>
  ) => {
    setBackupError('');
    setPendingBackup(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const validated = parseBackupJson(text);
      setPendingBackup(validated);
      setBackupFileName(file.name);
    } catch {
      setBackupError(
        lang === 'bn'
          ? 'সঠিক ব্যাকআপ (.json) ফাইল নয়। অনুগ্রহ করে এই সফটওয়্যার থেকে নেওয়া ব্যাকআপ ফাইল নির্বাচন করুন।'
          : 'Invalid backup file. Please select a valid .json backup exported from this app.'
      );
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingBackup) return;
    setRestoreBusy(true);
    setBackupError('');
    try {
      await restoreBackup(pendingBackup);
      setPendingBackup(null);
      setBackupFileName('');
      showSaved(
        lang === 'bn'
          ? 'ব্যাকআপ ফাইল থেকে সকল তথ্য সফলভাবে রিস্টোর ও ডাটাবেসে সেভ হয়েছে।'
          : 'Backup restored and synced to database successfully.'
      );
    } catch {
      setBackupError(
        lang === 'bn'
          ? 'ব্যাকআপ রিস্টোর করতে সমস্যা হয়েছে।'
          : 'Failed to restore backup file.'
      );
    } finally {
      setRestoreBusy(false);
    }
  };

  const handleConnectGmailSubmit = (e: FormEvent) => {
    e.preventDefault();
    setGmailError('');
    setGmailNotice('');
    const trimmed = newGmailInput.trim().toLowerCase();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setGmailError(
        lang === 'bn'
          ? 'অনুগ্রহ করে সঠিক Gmail / ইমেইল ঠিকানা লিখুন।'
          : 'Please enter a valid Gmail / email address.'
      );
      return;
    }
    if (
      linkGmailAsAdmin &&
      gmailAdminPassword.trim().length > 0 &&
      gmailAdminPassword.trim().length < 6
    ) {
      setGmailError(
        lang === 'bn'
          ? 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।'
          : 'Password must be at least 6 characters.'
      );
      return;
    }
    connectNewGmail({
      gmail: trimmed,
      adminName: gmailAdminName,
      adminPassword: gmailAdminPassword,
      linkAsAdminLogin: linkGmailAsAdmin,
      updateSchoolEmail: updateSchoolEmailToo,
    });
    if (updateSchoolEmailToo) {
      setSchoolEmail(trimmed);
    }
    setGmailAdminPassword('');
    setGmailNotice(
      lang === 'bn'
        ? `নতুন Gmail (${trimmed}) সফলভাবে যুক্ত ও ডাটাবেসে সংরক্ষণ করা হয়েছে।`
        : `Gmail (${trimmed}) connected and synced to database.`
    );
  };

  const handleGooglePopupConnect = async () => {
    setGmailError('');
    setGmailNotice('');
    setGoogleAuthBusy(true);
    try {
      const res = await connectGoogleAccountPopup();
      setNewGmailInput(res.email);
      setSchoolEmail(res.email);
      setGmailNotice(
        lang === 'bn'
          ? `Google অ্যাকাউন্ট (${res.email}) সফলভাবে যুক্ত হয়েছে।`
          : `Google account (${res.email}) connected successfully.`
      );
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user') {
        setGmailError(
          lang === 'bn'
            ? 'Google সাইন-ইন পপআপ বন্ধ করা হয়েছে।'
            : 'Google sign-in popup was closed.'
        );
      } else {
        setGmailError(
          lang === 'bn'
            ? 'Google Sign-In পপআপ চালু করতে Firebase Console → Authentication → Sign-in method থেকে Google চালু করুন, অথবা নিচের ফর্মে সরাসরি Gmail লিখে যুক্ত করুন।'
            : 'Enable Google provider in Firebase Console → Authentication → Sign-in method to use popup sign-in, or enter your Gmail manually below.'
        );
      }
    } finally {
      setGoogleAuthBusy(false);
    }
  };

  const handleExecuteReset = async () => {
    if (!confirmResetStep) return;
    setResetBusy(true);
    try {
      if (confirmResetStep === 'attendance') {
        resetAttendanceLogs();
        showSaved(
          lang === 'bn'
            ? 'সকল হাজিরা লগ মুছে ফেলা হয়েছে।'
            : 'All attendance logs cleared.'
        );
      } else if (confirmResetStep === 'allData') {
        resetAllData();
        showSaved(
          lang === 'bn'
            ? 'সকল শিক্ষার্থী, হাজিরা, Daily Check, ছুটি ও জরিমানার ডাটা রিসেট করা হয়েছে।'
            : 'All student and attendance records have been reset.'
        );
      } else if (confirmResetStep === 'factory') {
        await factoryResetEverything();
        showSaved(
          lang === 'bn'
            ? 'সফটওয়্যারের সকল ডাটা ও সেটিংস সম্পূর্ণ রিসেট করা হয়েছে।'
            : 'Factory reset completed across local and database.'
        );
      }
    } finally {
      setResetBusy(false);
      setConfirmResetStep(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          {t.settings.title}
        </h1>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-full lg:w-fit">
        {(
          [
            { id: 'branding', label: t.settings.brandingTab },
            { id: 'general', label: t.settings.generalTab },
            { id: 'modules', label: t.settings.modulesTab },
            { id: 'classes', label: t.settings.classesTab },
            { id: 'holidays', label: t.settings.holidaysTab },
            { id: 'staff', label: t.settings.staffTab },
            { id: 'backup', label: t.settings.backupTab },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              tab === item.id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {savedBanner && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-3 text-sm font-medium">
          {savedBanner}
        </div>
      )}

      {/* TAB 1: BRANDING & BACKGROUND PHOTO */}
      {tab === 'branding' && (
        <form onSubmit={handleSaveBranding} className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Login Background Photo Card */}
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <ImageIcon className="w-4 h-4 text-emerald-700" />
                    <span>{t.settings.loginBgTitle}</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {t.settings.loginBgDesc}
                  </p>
                </div>
                {loginBackgroundUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setLoginBackgroundUrl('');
                      updateSchoolSettings({ ...settings, loginBackgroundUrl: '' });
                      showSaved(t.settings.savedSuccess);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t.settings.removeBgPhoto}</span>
                  </button>
                )}
              </div>

              {/* Background Preview Box */}
              <div className="relative h-44 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center">
                {loginBackgroundUrl ? (
                  <>
                    <img
                      src={loginBackgroundUrl}
                      alt="Login Background Preview"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-slate-950/35 flex items-center justify-center">
                      <div className="bg-white/95 rounded-lg px-4 py-2 text-xs font-bold text-slate-900 shadow-md">
                        {appTitleBn || appTitleEn}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="text-center text-xs text-slate-400 px-4">
                    <ImageIcon className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                    <span>{t.settings.loginBgDesc}</span>
                  </div>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <label className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{t.settings.uploadBgPhoto}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleBgUpload}
                    className="hidden"
                  />
                </label>

                <input
                  type="text"
                  value={
                    loginBackgroundUrl.startsWith('data:') ? '' : loginBackgroundUrl
                  }
                  onChange={(e) => setLoginBackgroundUrl(e.target.value)}
                  placeholder={t.settings.orBgUrl}
                  className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>

              {/* Overlay Darkness Control */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                  <span>{t.settings.overlayDarkness}</span>
                  <span className="font-mono-tabular text-slate-500">
                    {loginOverlayOpacity}%
                  </span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {OVERLAY_STEPS.map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setLoginOverlayOpacity(val)}
                      className={`py-1.5 rounded-lg border text-xs font-mono-tabular font-semibold cursor-pointer transition-colors ${
                        loginOverlayOpacity === val
                          ? 'bg-emerald-700 border-emerald-700 text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {val}%
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* School Logo & Identity Card */}
            <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-bold text-slate-900">
                  {t.settings.schoolLogoTitle}
                </h2>
                {schoolLogoUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setSchoolLogoUrl('');
                      updateSchoolSettings({ ...settings, schoolLogoUrl: '' });
                      showSaved(t.settings.savedSuccess);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{t.settings.resetLogo}</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-4">
                <img
                  src={schoolLogoUrl || SCHOOL_CREST_URL}
                  alt="School Logo"
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-xl object-cover border border-slate-200 bg-white shrink-0"
                />
                <div className="flex-1 space-y-2">
                  <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-emerald-700" />
                    <span>{t.settings.uploadLogo}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleLogoUpload}
                      className="hidden"
                    />
                  </label>
                  <input
                    type="text"
                    value={schoolLogoUrl.startsWith('data:') ? '' : schoolLogoUrl}
                    onChange={(e) => setSchoolLogoUrl(e.target.value)}
                    placeholder={t.settings.orBgUrl}
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.settings.schoolNameEn}
                  </label>
                  <input
                    type="text"
                    required
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.settings.schoolNameBn}
                  </label>
                  <input
                    type="text"
                    required
                    value={schoolNameBn}
                    onChange={(e) => setSchoolNameBn(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.settings.appTitleEn}
                  </label>
                  <input
                    type="text"
                    value={appTitleEn}
                    onChange={(e) => setAppTitleEn(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.settings.appTitleBn}
                  </label>
                  <input
                    type="text"
                    value={appTitleBn}
                    onChange={(e) => setAppTitleBn(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.settings.academicSession}
                  </label>
                  <input
                    type="text"
                    value={academicSession}
                    onChange={(e) => setAcademicSession(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular"
                    placeholder="2026"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.settings.schoolAddress}
                  </label>
                  <input
                    type="text"
                    value={schoolAddress}
                    onChange={(e) => setSchoolAddress(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.settings.schoolEmail}
                  </label>
                  <input
                    type="email"
                    value={schoolEmail}
                    onChange={(e) => setSchoolEmail(e.target.value)}
                    placeholder="info@school.edu.bd"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{t.common.save}</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* TAB 2: TIMING & ATTENDANCE RULES */}
      {tab === 'general' && (
        <div className="max-w-3xl">
          <form
            onSubmit={handleSaveGeneral}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.settings.lateTime}
                </label>
                <input
                  type="time"
                  required
                  value={lateThresholdTime}
                  onChange={(e) => setLateThresholdTime(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  {t.settings.lateTimeHelp}
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.settings.latePenaltyLabel}
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  required
                  value={latePenaltyThreshold}
                  onChange={(e) => setLatePenaltyThreshold(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  {t.settings.latePenaltyHelp}
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.settings.lowAttendanceLabel}
                </label>
                <input
                  type="number"
                  min={10}
                  max={100}
                  required
                  value={lowAttendanceThreshold}
                  onChange={(e) =>
                    setLowAttendanceThreshold(Number(e.target.value))
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  {t.settings.lowAttendanceHelp}
                </p>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{t.common.save}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB: MODULES (DAILY CHECK, LEAVE APPLICATION & FINE TAKA) */}
      {tab === 'modules' && (
        <form onSubmit={handleSaveModules} className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Daily Check Items Manager */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <CheckSquare className="w-4 h-4 text-emerald-700" />
                    <span>{t.settings.dailyCheckConfigTitle}</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {t.settings.dailyCheckConfigDesc}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleResetDailyCheckItems}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t.settings.resetItemsBtn}</span>
                </button>
              </div>

              <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={dailyCheckEnabled}
                  onChange={(e) => setDailyCheckEnabled(e.target.checked)}
                  className="accent-emerald-700 w-4 h-4"
                />
                <span>{t.settings.enableDailyCheck}</span>
              </label>

              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                {dailyCheckItems.map((item) => (
                  <div
                    key={item.id}
                    className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2.5 bg-white"
                  >
                    <input
                      type="checkbox"
                      checked={item.enabled !== false}
                      onChange={() => handleToggleDailyCheckItem(item.id)}
                      className="accent-emerald-700 w-4 h-4 shrink-0 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={item.labelBn}
                      onChange={(e) =>
                        handleUpdateDailyCheckLabel(item.id, 'labelBn', e.target.value)
                      }
                      placeholder="বাংলা নাম"
                      className="flex-1 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                    <input
                      type="text"
                      value={item.labelEn}
                      onChange={(e) =>
                        handleUpdateDailyCheckLabel(item.id, 'labelEn', e.target.value)
                      }
                      placeholder="English Name"
                      className="flex-1 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                    {dailyCheckItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveDailyCheckItem(item.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-700 hover:bg-red-50 cursor-pointer self-end sm:self-center shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <input
                  type="text"
                  value={newCheckItemBn}
                  onChange={(e) => setNewCheckItemBn(e.target.value)}
                  placeholder={t.settings.newItemBn}
                  className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
                <input
                  type="text"
                  value={newCheckItemEn}
                  onChange={(e) => setNewCheckItemEn(e.target.value)}
                  placeholder={t.settings.newItemEn}
                  className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
                <button
                  type="button"
                  onClick={handleAddDailyCheckItem}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t.settings.addItemBtn}</span>
                </button>
              </div>
            </div>

            {/* Right Column: Fine Taka & Leave Application Config */}
            <div className="lg:col-span-5 space-y-6">
              {/* Fine Taka Settings */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Banknote className="w-4 h-4 text-emerald-700" />
                    <span>{t.settings.fineConfigTitle}</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {t.settings.fineConfigDesc}
                  </p>
                </div>

                <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fineModuleEnabled}
                    onChange={(e) => setFineModuleEnabled(e.target.checked)}
                    className="accent-emerald-700 w-4 h-4"
                  />
                  <span>{t.settings.enableFineModule}</span>
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t.settings.fineRateLabel}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={10}
                      required
                      value={finePerAbsentDay}
                      onChange={(e) => setFinePerAbsentDay(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {t.settings.fineCurrencyLabel}
                    </label>
                    <input
                      type="text"
                      value={fineCurrencySymbol}
                      onChange={(e) => setFineCurrencySymbol(e.target.value)}
                      placeholder="৳"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeLatePenaltyInFine}
                    onChange={(e) => setIncludeLatePenaltyInFine(e.target.checked)}
                    className="accent-emerald-700 w-4 h-4"
                  />
                  <span>{t.settings.includeLatePenaltyFine}</span>
                </label>

                {!confirmClearFine ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClearFine(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t.settings.clearFineLedger}</span>
                  </button>
                ) : (
                  <div className="p-3 rounded-lg border border-red-200 bg-red-50/70 space-y-2">
                    <p className="text-xs text-red-900 font-medium">
                      {t.settings.clearFineConfirm}
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          resetFineLedger();
                          setConfirmClearFine(false);
                          showSaved(t.settings.savedSuccess);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-semibold cursor-pointer"
                      >
                        {t.settings.clearFineLedger}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearFine(false)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        {t.common.cancel}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Leave Application Settings */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <FileText className="w-4 h-4 text-emerald-700" />
                    <span>{t.settings.leaveConfigTitle}</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {t.settings.leaveConfigDesc}
                  </p>
                </div>

                <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={leaveModuleEnabled}
                    onChange={(e) => setLeaveModuleEnabled(e.target.checked)}
                    className="accent-emerald-700 w-4 h-4"
                  />
                  <span>{t.settings.enableLeaveModule}</span>
                </label>

                <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoMarkLeaveAttendance}
                    onChange={(e) => setAutoMarkLeaveAttendance(e.target.checked)}
                    className="accent-emerald-700 w-4 h-4"
                  />
                  <span>{t.settings.autoMarkLeaveLabel}</span>
                </label>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{t.common.save}</span>
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* TAB 3: CLASSES & DEPARTMENTS MANAGER */}
      {tab === 'classes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-emerald-700" />
                  <span>{t.settings.classesTitle}</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {t.settings.classesDesc}
                </p>
              </div>
              <button
                type="button"
                onClick={handleResetClasses}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t.settings.resetClassesBtn}</span>
              </button>
            </div>

            <div className="divide-y divide-slate-200">
              {classCatalog.map((grp, idx) => (
                <div
                  key={grp.className}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="text-sm font-bold text-slate-900">
                      {grp.className}
                    </div>
                    <input
                      type="text"
                      defaultValue={grp.sections.join(', ')}
                      onBlur={(e) =>
                        handleUpdateClassSections(idx, e.target.value)
                      }
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    />
                  </div>
                  {classCatalog.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveClassGroup(idx)}
                      className="p-2 rounded-lg text-slate-400 hover:text-red-700 hover:bg-red-50 cursor-pointer self-end sm:self-center shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <form
            onSubmit={handleAddClassGroup}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3.5"
          >
            <h2 className="text-sm font-bold text-slate-900">
              {t.settings.addClassBtn}
            </h2>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.settings.newClassName}
              </label>
              <input
                type="text"
                required
                value={newClassName}
                onChange={(e) => setNewClassName(e.target.value)}
                placeholder="যেমন: ৭ম সেমিস্টার বা অষ্টম"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.settings.newClassSections}
              </label>
              <input
                type="text"
                required
                value={newClassSections}
                onChange={(e) => setNewClassSections(e.target.value)}
                placeholder="কম্পিউটার, সিভিল, ইলেকট্রিক্যাল"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.settings.addClassBtn}</span>
            </button>
          </form>
        </div>
      )}

      {/* TAB 4: HOLIDAYS */}
      {tab === 'holidays' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Weekly Holidays */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900">
              {t.settings.weeklyHolidays}
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              {WEEKDAYS.map((day) => {
                const checked = weeklyHolidays.includes(day);
                return (
                  <label
                    key={day}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                      checked
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleWeekday(day)}
                      className="accent-emerald-700"
                    />
                    <span>{day}</span>
                  </label>
                );
              })}
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => {
                  updateSchoolSettings({ ...settings, weeklyHolidays });
                  showSaved(t.settings.savedSuccess);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{t.common.save}</span>
              </button>
            </div>
          </div>

          {/* Specific Holiday Dates */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900">
              {t.settings.specificHolidays}
            </h2>

            <form
              onSubmit={handleAddHoliday}
              className="flex flex-col sm:flex-row gap-2"
            >
              <input
                type="date"
                required
                value={newHolidayDate}
                onChange={(e) => setNewHolidayDate(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono-tabular"
              />
              <input
                type="text"
                required
                value={newHolidayTitle}
                onChange={(e) => setNewHolidayTitle(e.target.value)}
                placeholder={t.settings.holidayTitle}
                className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.settings.addHoliday}</span>
              </button>
            </form>

            <div className="divide-y divide-slate-200 border-t border-slate-200">
              {holidays.map((h) => (
                <div
                  key={h.date}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    <span className="font-mono-tabular font-semibold text-slate-800">
                      {h.date}
                    </span>
                    <span className="text-slate-600">{h.title}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveHoliday(h.date)}
                    className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: USERS & CLICKABLE ACCESS PERMISSIONS */}
      {tab === 'staff' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-700" />
              <h2 className="text-sm font-bold text-slate-900">
                {t.settings.staffTab}
              </h2>
            </div>
            <div className="divide-y divide-slate-200">
              {accounts.map((acc) => {
                const isEditing = editingAccountId === acc.id;
                const effectivePerms = Array.isArray(acc.permissions)
                  ? acc.permissions
                  : DEFAULT_PERMISSIONS_BY_ROLE[acc.role];
                const editOptions = getPermissionOptionsForRole(editAccRole);

                return (
                  <div key={acc.id} className="px-5 py-3.5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 flex items-center gap-2 flex-wrap">
                          <span>{acc.name}</span>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                            {acc.role === 'admin'
                              ? t.adminRole
                              : acc.role === 'teacher'
                                ? t.teacherRole
                                : t.studentRole}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 font-mono-tabular mt-0.5 break-all">
                          {acc.email || (lang === 'bn' ? 'পাসওয়ার্ড ছাড়া আইডি লগইন' : 'Passwordless ID Login')}
                          {acc.role === 'student' && acc.studentId
                            ? ` · ${acc.studentId}`
                            : ''}
                        </div>
                        <div className="flex flex-wrap items-center gap-1 mt-2">
                          {effectivePerms.map((permId) => {
                            const meta = getPermissionOptionsForRole(acc.role).find(
                              (o) => o.id === permId
                            );
                            return (
                              <span
                                key={permId}
                                className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-emerald-50 border border-emerald-200 text-emerald-800"
                              >
                                {meta ? (lang === 'bn' ? meta.labelBn : meta.labelEn) : permId}
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            isEditing
                              ? setEditingAccountId(null)
                              : startEditingAccount(acc)
                          }
                          title={lang === 'bn' ? 'অ্যাক্সেস পরিবর্তন' : 'Edit Access'}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                            isEditing
                              ? 'bg-slate-900 border-slate-900 text-white'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {isEditing ? (
                            <X className="w-3.5 h-3.5" />
                          ) : (
                            <Pencil className="w-3.5 h-3.5 text-emerald-700" />
                          )}
                          <span className="hidden sm:inline">
                            {isEditing
                              ? t.common.close
                              : lang === 'bn'
                                ? 'অ্যাক্সেস'
                                : 'Access'}
                          </span>
                        </button>

                        {acc.id !== user?.id && (
                          <button
                            type="button"
                            onClick={() => removeStaffAccount(acc.id)}
                            title={t.common.delete}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {isEditing && (
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <ShieldCheck className="w-4 h-4 text-emerald-700" />
                            <span className="text-xs font-bold text-slate-900">
                              {lang === 'bn'
                                ? 'অ্যাক্সেস নির্বাচন করুন'
                                : 'Select Access Permissions'}
                            </span>
                          </div>
                          <select
                            value={editAccRole}
                            onChange={(e) => {
                              const nextRole = e.target.value as UserRole;
                              setEditAccRole(nextRole);
                              setEditAccPermissions([
                                ...DEFAULT_PERMISSIONS_BY_ROLE[nextRole],
                              ]);
                            }}
                            className="px-2.5 py-1 text-xs border border-slate-200 rounded-md bg-white"
                          >
                            <option value="teacher">{t.teacherRole}</option>
                            <option value="admin">{t.adminRole}</option>
                            <option value="student">{t.studentRole}</option>
                          </select>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {editOptions.map((opt) => {
                            const checked = editAccPermissions.includes(opt.id);
                            return (
                              <label
                                key={opt.id}
                                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md border text-xs cursor-pointer transition-colors ${
                                  checked
                                    ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-medium'
                                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-100'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleEditAccountPermission(opt.id)}
                                  className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                                />
                                <span>{lang === 'bn' ? opt.labelBn : opt.labelEn}</span>
                              </label>
                            );
                          })}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex items-center gap-2 text-[11px] font-semibold">
                            <button
                              type="button"
                              onClick={() =>
                                setEditAccPermissions(editOptions.map((o) => o.id))
                              }
                              className="text-emerald-700 hover:underline cursor-pointer"
                            >
                              {lang === 'bn' ? 'সব নির্বাচন' : 'Select All'}
                            </button>
                            <span className="text-slate-300">·</span>
                            <button
                              type="button"
                              onClick={() => setEditAccPermissions([])}
                              className="text-slate-500 hover:underline cursor-pointer"
                            >
                              {lang === 'bn' ? 'সব বাদ' : 'Clear'}
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSaveAccountAccess(acc.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>{t.common.save}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <form
            onSubmit={handleCreateStaff}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3.5"
          >
            <h2 className="text-sm font-bold text-slate-900">
              {t.settings.addStaff}
            </h2>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.settings.staffRole}
              </label>
              <select
                value={staffRole}
                onChange={(e) => handleStaffRoleChange(e.target.value as UserRole)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="teacher">{t.teacherRole}</option>
                <option value="admin">{t.adminRole}</option>
                <option value="student">{t.studentRole}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.settings.staffName}
              </label>
              <input
                type="text"
                required
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            {staffRole === 'student' ? (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.settings.linkedStudentId} *
                </label>
                <input
                  type="text"
                  required
                  list="settings-student-id-list"
                  value={linkedStudentId}
                  onChange={(e) => setLinkedStudentId(e.target.value)}
                  placeholder="STD-2026-001"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono-tabular uppercase"
                />
                <datalist id="settings-student-id-list">
                  {students.map((s) => (
                    <option key={s.id} value={s.studentId}>
                      {s.name} ({s.studentId})
                    </option>
                  ))}
                </datalist>
                <p className="text-[11px] text-slate-500 mt-1">
                  {lang === 'bn'
                    ? 'শিক্ষার্থীর জন্য পাসওয়ার্ড লাগবে না — শুধু এই আইডি দিয়ে লগইন করবে।'
                    : 'No password needed for students — they log in using this Student ID only.'}
                </p>
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.email}
                  </label>
                  <input
                    type="email"
                    required
                    value={staffEmail}
                    onChange={(e) => setStaffEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.password}
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={staffPassword}
                    onChange={(e) => setStaffPassword(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </>
            )}

            {/* Clickable Checkbox Access Control */}
            <div className="pt-2 border-t border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                  <span>
                    {lang === 'bn'
                      ? 'কোন কোন অংশে অ্যাক্সেস পাবে (ক্লিক করে সিলেক্ট করুন)'
                      : 'Access Permissions (Click to Select)'}
                  </span>
                </span>
              </div>
              <div className="flex items-center gap-2 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() =>
                    setStaffPermissions(
                      getPermissionOptionsForRole(staffRole).map((o) => o.id)
                    )
                  }
                  className="text-emerald-700 hover:underline cursor-pointer"
                >
                  {lang === 'bn' ? 'সব সিলেক্ট' : 'Select All'}
                </button>
                <span className="text-slate-300">·</span>
                <button
                  type="button"
                  onClick={() => setStaffPermissions([])}
                  className="text-slate-500 hover:underline cursor-pointer"
                >
                  {lang === 'bn' ? 'সব বাদ' : 'Clear All'}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {getPermissionOptionsForRole(staffRole).map((opt) => {
                  const checked = staffPermissions.includes(opt.id);
                  return (
                    <label
                      key={opt.id}
                      className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-medium'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleStaffPermission(opt.id)}
                        className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                      />
                      <span>{lang === 'bn' ? opt.labelBn : opt.labelEn}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {staffError && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {staffError}
              </div>
            )}
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
            >
              {t.settings.addStaff}
            </button>
          </form>
        </div>
      )}

      {/* TAB 6: BACKUP, RESTORE, CONNECT GMAIL & RESET ALL DATA */}
      {tab === 'backup' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* 1. Download & Upload Backup Card */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <FileJson className="w-4 h-4 text-emerald-700" />
                    <span>
                      {lang === 'bn'
                        ? 'ডাটা ব্যাকআপ ও আপলোড (Backup & Restore)'
                        : 'Data Backup & Restore (.json)'}
                    </span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {lang === 'bn'
                      ? 'সকল শিক্ষার্থী, হাজিরা, Daily Check, ছুটি, জরিমানা, ইউজার ও সেটিংসের পূর্ণ ব্যাকআপ ডাউনলোড বা রিস্টোর করুন।'
                      : 'Download a full snapshot of all students, attendance, checks, leaves, fines, users & settings, or restore from a saved file.'}
                  </p>
                </div>
              </div>

              {/* Current DB Counts Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 text-center">
                {[
                  {
                    label: lang === 'bn' ? 'শিক্ষার্থী' : 'Students',
                    count: students.length,
                  },
                  {
                    label: lang === 'bn' ? 'হাজিরা' : 'Attendance',
                    count: attendance.length,
                  },
                  {
                    label: 'Daily Check',
                    count: dailyChecks.length,
                  },
                  {
                    label: lang === 'bn' ? 'ছুটি' : 'Leaves',
                    count: leaveApplications.length,
                  },
                  {
                    label: lang === 'bn' ? 'জরিমানা' : 'Fines',
                    count: fineAdjustments.length,
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-2"
                  >
                    <div className="text-base font-extrabold text-slate-900 font-mono-tabular">
                      {stat.count}
                    </div>
                    <div className="text-[10px] font-semibold text-slate-500 truncate">
                      {stat.label}
                    </div>
                  </div>
                ))}
              </div>

              {/* Download Full Backup */}
              <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/60 space-y-3">
                <div className="text-xs font-bold text-emerald-900">
                  {lang === 'bn'
                    ? '১. সম্পূর্ণ ডাটা ব্যাকআপ ডাউনলোড করুন'
                    : '1. Download Full Database Backup'}
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleDownloadBackup}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'bn'
                        ? 'ব্যাকআপ ফাইল ডাউনলোড (.json)'
                        : 'Download Backup (.json)'}
                    </span>
                  </button>

                  {(settings.connectedGmail || settings.schoolEmail) && (
                    <a
                      href={`mailto:${encodeURIComponent(
                        settings.connectedGmail || settings.schoolEmail || ''
                      )}?subject=${encodeURIComponent(
                        `School Attendance Backup (${new Date()
                          .toISOString()
                          .slice(0, 10)})`
                      )}&body=${encodeURIComponent(
                        `Attached/saved full database backup for ${settings.schoolName}. Students: ${students.length}, Attendance Records: ${attendance.length}.`
                      )}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-800 text-xs font-semibold"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>
                        {lang === 'bn'
                          ? 'Gmail এ পাঠান'
                          : 'Send via Email App'}
                      </span>
                    </a>
                  )}
                </div>
              </div>

              {/* Upload & Restore Backup File */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                <div className="text-xs font-bold text-slate-900">
                  {lang === 'bn'
                    ? '২. ব্যাকআপ ফাইল আপলোড ও রিস্টোর করুন'
                    : '2. Upload & Restore Backup File'}
                </div>
                <p className="text-[11px] text-slate-500">
                  {lang === 'bn'
                    ? 'আগে ডাউনলোড করা .json ব্যাকআপ ফাইলটি আপলোড করলে সব তথ্য সফটওয়্যার ও ফায়ারবেস ডাটাবেসে ফিরে আসবে।'
                    : 'Upload a previously exported .json backup file to restore all records into local storage and Firebase Firestore.'}
                </p>

                <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-emerald-700" />
                  <span>
                    {lang === 'bn'
                      ? 'ব্যাকআপ ফাইল নির্বাচন করুন (.json)'
                      : 'Choose Backup File (.json)'}
                  </span>
                  <input
                    type="file"
                    accept=".json,application/json"
                    onChange={handleBackupFileSelected}
                    className="hidden"
                  />
                </label>

                {backupError && (
                  <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {backupError}
                  </div>
                )}

                {pendingBackup && (
                  <div className="rounded-xl border border-sky-200 bg-sky-50 p-3.5 space-y-3">
                    <div className="text-xs font-bold text-sky-950">
                      {lang === 'bn'
                        ? `ফাইল পাওয়া গেছে: ${backupFileName}`
                        : `Ready to Restore: ${backupFileName}`}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] text-sky-900">
                      <div>
                        {lang === 'bn' ? 'শিক্ষার্থী:' : 'Students:'}{' '}
                        <strong>{pendingBackup.data.students.length}</strong>
                      </div>
                      <div>
                        {lang === 'bn' ? 'হাজিরা:' : 'Attendance:'}{' '}
                        <strong>{pendingBackup.data.attendance.length}</strong>
                      </div>
                      <div>
                        Daily Check:{' '}
                        <strong>{pendingBackup.data.dailyChecks.length}</strong>
                      </div>
                      <div>
                        {lang === 'bn' ? 'ছুটির আবেদন:' : 'Leaves:'}{' '}
                        <strong>
                          {pendingBackup.data.leaveApplications.length}
                        </strong>
                      </div>
                      <div>
                        {lang === 'bn' ? 'জরিমানা:' : 'Fines:'}{' '}
                        <strong>
                          {pendingBackup.data.fineAdjustments.length}
                        </strong>
                      </div>
                      <div>
                        {lang === 'bn' ? 'ইউজার:' : 'Users:'}{' '}
                        <strong>{pendingBackup.data.accounts.length}</strong>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={restoreBusy}
                        onClick={handleConfirmRestore}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>
                          {restoreBusy
                            ? lang === 'bn'
                              ? 'রিস্টোর হচ্ছে...'
                              : 'Restoring...'
                            : lang === 'bn'
                              ? 'রিস্টোর নিশ্চিত করুন'
                              : 'Restore Backup Now'}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={restoreBusy}
                        onClick={() => {
                          setPendingBackup(null);
                          setBackupFileName('');
                        }}
                        className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        {t.common.cancel}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 2. Connect New Gmail Card */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Mail className="w-4 h-4 text-emerald-700" />
                  <span>
                    {lang === 'bn'
                      ? 'নতুন Gmail সংযুক্ত করুন (Connect Gmail)'
                      : 'Connect New Gmail Account'}
                  </span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {lang === 'bn'
                    ? 'নতুন Gmail যুক্ত করে অ্যাডমিন লগইন ও বিদ্যালয়ের ব্যাকআপ ইমেইল হিসেবে সংরক্ষণ করুন।'
                    : 'Link a new Gmail address for Admin sign-in, school contact, and backup notifications across all devices.'}
                </p>
              </div>

              {/* Currently Connected Status Box */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">
                    {lang === 'bn'
                      ? 'বর্তমান সংযুক্ত Gmail:'
                      : 'Connected Gmail:'}
                  </span>
                  <span className="font-mono-tabular font-bold text-emerald-800">
                    {settings.connectedGmail ||
                      settings.schoolEmail ||
                      (lang === 'bn' ? 'যুক্ত নেই' : 'Not linked')}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">
                    {lang === 'bn'
                      ? 'প্রধান অ্যাডমিন লগইন ইমেইল:'
                      : 'Primary Admin Login:'}
                  </span>
                  <span className="font-mono-tabular font-semibold text-slate-800">
                    {accounts.find((a) => a.role === 'admin')?.email ??
                      'admin@school.edu.bd'}
                  </span>
                </div>
              </div>

              {/* Google OAuth Popup Button */}
              <div>
                <button
                  type="button"
                  disabled={googleAuthBusy}
                  onClick={handleGooglePopupConnect}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-800 text-xs font-semibold cursor-pointer shadow-2xs"
                >
                  <Mail className="w-4 h-4 text-red-600" />
                  <span>
                    {googleAuthBusy
                      ? lang === 'bn'
                        ? 'Google সংযোগ হচ্ছে...'
                        : 'Connecting Google...'
                      : lang === 'bn'
                        ? 'Google অ্যাকাউন্ট দিয়ে সরাসরি কানেক্ট করুন'
                        : 'Connect with Google Account (Popup)'}
                  </span>
                </button>
              </div>

              <div className="relative flex items-center">
                <div className="flex-grow border-t border-slate-200" />
                <span className="mx-3 text-[11px] font-semibold text-slate-400 uppercase">
                  {lang === 'bn' ? 'অথবা সরাসরি লিখুন' : 'Or Link Manually'}
                </span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

              <form onSubmit={handleConnectGmailSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {lang === 'bn'
                      ? 'নতুন Gmail ঠিকানা *'
                      : 'New Gmail Address *'}
                  </label>
                  <input
                    type="email"
                    required
                    value={newGmailInput}
                    onChange={(e) => setNewGmailInput(e.target.value)}
                    placeholder="example@gmail.com"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {lang === 'bn'
                        ? 'অ্যাডমিনের নাম (ঐচ্ছিক)'
                        : 'Admin Name (Optional)'}
                    </label>
                    <input
                      type="text"
                      value={gmailAdminName}
                      onChange={(e) => setGmailAdminName(e.target.value)}
                      placeholder="Md. Sohel..."
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {lang === 'bn'
                        ? 'লগইন পাসওয়ার্ড (ঐচ্ছিক)'
                        : 'Login Password (Optional)'}
                    </label>
                    <input
                      type="password"
                      value={gmailAdminPassword}
                      onChange={(e) => setGmailAdminPassword(e.target.value)}
                      placeholder="••••••"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={updateSchoolEmailToo}
                      onChange={(e) => setUpdateSchoolEmailToo(e.target.checked)}
                      className="accent-emerald-700"
                    />
                    <span>
                      {lang === 'bn'
                        ? 'বিদ্যালয়ের ইমেইল ও হেডার ইমেইল হিসেবেও সেট করুন'
                        : 'Also update School Contact & Header Email'}
                    </span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={linkGmailAsAdmin}
                      onChange={(e) => setLinkGmailAsAdmin(e.target.checked)}
                      className="accent-emerald-700"
                    />
                    <span>
                      {lang === 'bn'
                        ? 'এই Gmail দিয়ে অ্যাডমিন লগইন যুক্ত/আপডেট করুন'
                        : 'Update / link as Primary Admin Login Gmail'}
                    </span>
                  </label>
                </div>

                {gmailError && (
                  <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {gmailError}
                  </div>
                )}
                {gmailNotice && (
                  <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 font-medium">
                    {gmailNotice}
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'bn'
                      ? 'Gmail কানেক্ট ও সেভ করুন'
                      : 'Connect & Save Gmail'}
                  </span>
                </button>
              </form>
            </div>
          </div>

          {/* 3. Full Data Reset Zone */}
          <div className="bg-white border border-red-200 rounded-xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-red-50 text-red-700 shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  {lang === 'bn'
                    ? 'সকল ডাটা রিসেট (Reset All Data)'
                    : 'Reset Software & Database Records'}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {lang === 'bn'
                    ? 'রিসেট করার আগে অবশ্যই উপরের "ব্যাকআপ ফাইল ডাউনলোড" বাটন থেকে একটি ব্যাকআপ রেখে নিন। রিসেট করলে লোকাল ও Firebase ডাটাবেস থেকে তথ্য মুছে যাবে।'
                    : 'Download a backup above before resetting. Reset actions erase records from both local cache and Firebase Firestore.'}
                </p>
              </div>
            </div>

            {confirmResetStep ? (
              <div className="rounded-xl border border-red-300 bg-red-50 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-start gap-2.5 text-xs text-red-900">
                  <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">
                      {confirmResetStep === 'attendance'
                        ? lang === 'bn'
                          ? 'আপনি কি নিশ্চিত সকল হাজিরা লগ মুছে ফেলতে চান?'
                          : 'Confirm clearing all attendance logs?'
                        : confirmResetStep === 'allData'
                          ? lang === 'bn'
                            ? 'আপনি কি নিশ্চিত সকল শিক্ষার্থী, হাজিরা, Daily Check, ছুটি ও জরিমানার ডাটা মুছে ফেলতে চান?'
                            : 'Confirm deleting ALL students, attendance, daily checks, leaves, and fines?'
                          : lang === 'bn'
                            ? 'আপনি কি নিশ্চিত ফ্যাক্টরি রিসেট করতে চান? এতে সকল ডাটার পাশাপাশি স্কুল সেটিংস ও লোগো রিসেট হবে!'
                            : 'Confirm Factory Reset? This erases ALL records AND resets school settings & logo!'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={resetBusy}
                    onClick={handleExecuteReset}
                    className="px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                  >
                    {resetBusy
                      ? lang === 'bn'
                        ? 'রিসেট হচ্ছে...'
                        : 'Resetting...'
                      : lang === 'bn'
                        ? 'হ্যাঁ, রিসেট করুন'
                        : 'Yes, Reset'}
                  </button>
                  <button
                    type="button"
                    disabled={resetBusy}
                    onClick={() => setConfirmResetStep(null)}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    {t.common.cancel}
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => setConfirmResetStep('attendance')}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t.settings.clearAttendance}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmResetStep('allData')}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t.settings.clearAllData}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmResetStep('factory')}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'bn'
                      ? 'সম্পূর্ণ ফ্যাক্টরি রিসেট (সেটিংসহ)'
                      : 'Factory Reset (With Settings)'}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
