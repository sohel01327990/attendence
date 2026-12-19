import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { PrintPreviewModal } from '../components/PrintPreviewModal';
import { getFirstAllowedTab, userHasTabAccess } from '../constants/permissions';
import { getT, type TranslationKeys } from '../i18n/translations';
import { auth, googleProvider } from '../services/firebase';
import { attemptNativePrint, type PrintJobOptions } from '../services/printService';
import {
  fsClearAllRecords,
  fsClearAttendance,
  fsClearFineAdjustments,
  fsDeleteAccount,
  fsDeleteLeaveApplication,
  fsDeleteStudentCascade,
  fsResetEverything,
  fsRestoreFullBackup,
  fsSaveAccount,
  fsSaveAttendance,
  fsSaveAttendanceBatch,
  fsSaveDailyCheck,
  fsSaveDailyChecksBatch,
  fsSaveFineAdjustment,
  fsSaveLeaveApplication,
  fsSaveSettings,
  fsSaveStudent,
  subscribeToDatabase,
} from '../services/firestoreSyncService';
import {
  addAccount,
  applyBackupPayload,
  authenticateStudentById,
  authenticateUser,
  clearAllAttendance,
  clearAllFineAdjustments,
  clearAllRecords,
  clearSessionUser,
  createFullBackupPayload,
  deleteAccount,
  deleteLeaveApplication,
  deleteStudent,
  finalizeRemainingAbsent,
  getAccounts,
  getAttendanceRecords,
  getCurrentSessionUser,
  getDailyChecks,
  getFineAdjustments,
  getLeaveApplications,
  getSettings,
  getStudents,
  markAllVisiblePresent,
  markVisibleDailyCheckAllOk,
  processFaceScan,
  processQRScan,
  resetFactoryAll,
  reviewLeaveApplication,
  saveSettings,
  saveStudent,
  submitLeaveApplication,
  updateAccount,
  upsertAdminGmailAccount,
  upsertDailyCheck,
  upsertFineAdjustment,
  upsertManualAttendance,
  type QRScanResult,
} from '../services/storageService';
import type {
  ActiveTab,
  AppUser,
  AttendanceRecord,
  AttendanceStatus,
  DailyCheckRecord,
  FineAdjustmentRecord,
  FullBackupPayload,
  Language,
  LeaveApplication,
  LeaveApprovalStatus,
  SchoolSettings,
  StoredAccount,
  Student,
  UserRole,
} from '../types/attendance';

interface AppContextValue {
  user: AppUser | null;
  lang: Language;
  t: TranslationKeys;
  activeTab: ActiveTab;
  students: Student[];
  attendance: AttendanceRecord[];
  dailyChecks: DailyCheckRecord[];
  leaveApplications: LeaveApplication[];
  fineAdjustments: FineAdjustmentRecord[];
  settings: SchoolSettings;
  accounts: StoredAccount[];
  dbPermissionError: boolean;
  dismissDbPermissionError: () => void;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  setActiveTab: (tab: ActiveTab) => void;
  login: (email: string, password: string) => boolean;
  loginStudentById: (studentId: string) => boolean;
  quickLogin: (role: UserRole) => void;
  logout: () => void;
  createOrUpdateStudent: (
    data: Omit<Student, 'id' | 'createdAt'>,
    existingId?: string
  ) => Student;
  removeStudent: (id: string) => void;
  scanStudentQR: (code: string) => QRScanResult;
  scanStudentFace: (studentId: string) => QRScanResult;
  markManual: (date: string, student: Student, status: AttendanceStatus) => void;
  markVisiblePresent: (date: string, visibleStudents: Student[]) => void;
  finalizeDayAbsent: (date: string) => {
    blockedByHoliday: boolean;
    holidayReason: string;
    markedCount: number;
  };
  saveDailyCheck: (
    date: string,
    studentId: string,
    checks: Record<string, boolean>,
    otherNote: string
  ) => void;
  markVisibleAllChecked: (
    date: string,
    visibleStudents: Student[],
    enabledItemIds: string[]
  ) => void;
  createLeaveApplication: (
    input: Omit<LeaveApplication, 'id' | 'status' | 'createdAt'>
  ) => LeaveApplication;
  updateLeaveStatus: (
    id: string,
    status: LeaveApprovalStatus,
    reviewNote?: string
  ) => void;
  removeLeaveApplication: (id: string) => void;
  recordFineTransaction: (
    studentId: string,
    addPaidAmount: number,
    addWaivedAmount: number,
    note?: string
  ) => void;
  resetFineLedger: () => void;
  updateSchoolSettings: (next: SchoolSettings) => void;
  createStaffAccount: (acc: Omit<StoredAccount, 'id' | 'createdAt'>) => void;
  updateStaffAccount: (
    id: string,
    patch: Partial<Omit<StoredAccount, 'id' | 'createdAt'>>
  ) => void;
  removeStaffAccount: (id: string) => void;
  resetAttendanceLogs: () => void;
  resetAllData: () => void;
  factoryResetEverything: () => Promise<void>;
  exportBackupPayload: () => FullBackupPayload;
  restoreBackup: (payload: FullBackupPayload) => Promise<void>;
  connectNewGmail: (opts: {
    gmail: string;
    adminName?: string;
    adminPassword?: string;
    linkAsAdminLogin: boolean;
    updateSchoolEmail: boolean;
  }) => void;
  connectGoogleAccountPopup: () => Promise<{ email: string; displayName: string }>;
  requestPrint: (options: PrintJobOptions) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const LANG_KEY = 'ssa_lang_v1';

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => {
    const saved = localStorage.getItem(LANG_KEY);
    return saved === 'bn' ? 'bn' : 'en';
  });

  const [user, setUser] = useState<AppUser | null>(() => getCurrentSessionUser());
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    const initial = getCurrentSessionUser();
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const wantScanner =
        params.get('view') === 'scanner' || params.get('kiosk') === 'scanner';
      if (wantScanner && initial && userHasTabAccess(initial, 'scanner')) {
        return 'scanner';
      }
    }
    return getFirstAllowedTab(initial);
  });
  const [students, setStudents] = useState<Student[]>(() => getStudents());
  const [activePrintJob, setActivePrintJob] = useState<PrintJobOptions | null>(null);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>(() =>
    getAttendanceRecords()
  );
  const [dailyChecks, setDailyChecks] = useState<DailyCheckRecord[]>(() =>
    getDailyChecks()
  );
  const [leaveApplications, setLeaveApplications] = useState<LeaveApplication[]>(() =>
    getLeaveApplications()
  );
  const [fineAdjustments, setFineAdjustments] = useState<FineAdjustmentRecord[]>(() =>
    getFineAdjustments()
  );
  const [settings, setSettings] = useState<SchoolSettings>(() => getSettings());
  const [accounts, setAccounts] = useState<StoredAccount[]>(() => getAccounts());
  const [dbPermissionError, setDbPermissionError] = useState(false);

  const handleDbWriteError = useCallback((err: unknown) => {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'permission-denied') {
      setDbPermissionError(true);
    }
  }, []);

  // Real-time bidirectional sync with Firestore across all devices
  useEffect(() => {
    const unsubscribe = subscribeToDatabase({
      onSettings: (remote) => setSettings(remote),
      onAccounts: (remote) => setAccounts(remote),
      onStudents: (remote) => setStudents(remote),
      onAttendance: (remote) => setAttendance(remote),
      onDailyChecks: (remote) => setDailyChecks(remote),
      onLeaveApplications: (remote) => setLeaveApplications(remote),
      onFineAdjustments: (remote) => setFineAdjustments(remote),
      onSyncError: (msg) => {
        if (msg === 'FIRESTORE_PERMISSION_DENIED') {
          setDbPermissionError(true);
        }
      },
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    localStorage.setItem(LANG_KEY, lang);
  }, [lang]);

  useEffect(() => {
    if (!user) return;
    if (!userHasTabAccess(user, activeTab)) {
      setActiveTab(getFirstAllowedTab(user));
    }
  }, [user, activeTab]);

  const dismissDbPermissionError = useCallback(() => {
    setDbPermissionError(false);
  }, []);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => (prev === 'en' ? 'bn' : 'en'));
  }, []);

  const login = useCallback((email: string, password: string): boolean => {
    const found = authenticateUser(email, password);
    if (!found) return false;
    setUser(found);
    setActiveTab(getFirstAllowedTab(found));
    return true;
  }, []);

  const loginStudentById = useCallback((studentId: string): boolean => {
    const found = authenticateStudentById(studentId);
    if (!found) return false;
    setUser(found);
    setActiveTab(getFirstAllowedTab(found));
    return true;
  }, []);

  const quickLogin = useCallback((role: UserRole) => {
    if (role === 'student') {
      const allStudents = getStudents();
      const firstActive = allStudents.find((s) => s.active);
      if (firstActive) {
        const foundStu = authenticateStudentById(firstActive.studentId);
        if (foundStu) {
          setUser(foundStu);
          setActiveTab(getFirstAllowedTab(foundStu));
          return;
        }
      }
    }
    const allAccounts = getAccounts();
    const targetAccount =
      allAccounts.find((a) => a.role === role) ?? allAccounts[0];
    if (!targetAccount) return;
    const found = authenticateUser(targetAccount.email, targetAccount.password);
    if (found) {
      setUser(found);
      setActiveTab(getFirstAllowedTab(found));
    }
  }, []);

  const logout = useCallback(() => {
    clearSessionUser();
    setUser(null);
  }, []);

  const createOrUpdateStudent = useCallback(
    (data: Omit<Student, 'id' | 'createdAt'>, existingId?: string) => {
      const saved = saveStudent(data, existingId);
      setStudents(getStudents());
      void fsSaveStudent(saved).catch(handleDbWriteError);
      return saved;
    },
    [handleDbWriteError]
  );

  const removeStudent = useCallback(
    (id: string) => {
      const { deletedAttendanceIds } = deleteStudent(id);
      setStudents(getStudents());
      setAttendance(getAttendanceRecords());
      void fsDeleteStudentCascade(id, deletedAttendanceIds).catch(handleDbWriteError);
    },
    [handleDbWriteError]
  );

  const scanStudentQR = useCallback(
    (code: string): QRScanResult => {
      const res = processQRScan(code);
      if (res.outcome === 'success' && res.record) {
        setAttendance(getAttendanceRecords());
        void fsSaveAttendance(res.record).catch(handleDbWriteError);
      }
      return res;
    },
    [handleDbWriteError]
  );

  const scanStudentFace = useCallback(
    (studentId: string): QRScanResult => {
      const res = processFaceScan(studentId);
      if (res.outcome === 'success' && res.record) {
        setAttendance(getAttendanceRecords());
        void fsSaveAttendance(res.record).catch(handleDbWriteError);
      }
      return res;
    },
    [handleDbWriteError]
  );

  const markManual = useCallback(
    (date: string, student: Student, status: AttendanceStatus) => {
      const rec = upsertManualAttendance(date, student, status);
      setAttendance(getAttendanceRecords());
      void fsSaveAttendance(rec).catch(handleDbWriteError);
    },
    [handleDbWriteError]
  );

  const markVisiblePresent = useCallback(
    (date: string, visibleStudents: Student[]) => {
      const { all, updated } = markAllVisiblePresent(date, visibleStudents);
      setAttendance(all);
      if (updated.length > 0) {
        void fsSaveAttendanceBatch(updated).catch(handleDbWriteError);
      }
    },
    [handleDbWriteError]
  );

  const finalizeDayAbsent = useCallback(
    (date: string) => {
      const res = finalizeRemainingAbsent(date);
      setAttendance(getAttendanceRecords());
      if (res.additions.length > 0) {
        void fsSaveAttendanceBatch(res.additions).catch(handleDbWriteError);
      }
      return {
        blockedByHoliday: res.blockedByHoliday,
        holidayReason: res.holidayReason,
        markedCount: res.markedCount,
      };
    },
    [handleDbWriteError]
  );

  const saveDailyCheck = useCallback(
    (
      date: string,
      studentId: string,
      checks: Record<string, boolean>,
      otherNote: string
    ) => {
      const rec = upsertDailyCheck(
        date,
        studentId,
        checks,
        otherNote,
        user?.name ?? 'Staff'
      );
      setDailyChecks(getDailyChecks());
      void fsSaveDailyCheck(rec).catch(handleDbWriteError);
    },
    [user?.name, handleDbWriteError]
  );

  const markVisibleAllChecked = useCallback(
    (date: string, visibleStudents: Student[], enabledItemIds: string[]) => {
      const { all, updated } = markVisibleDailyCheckAllOk(
        date,
        visibleStudents,
        enabledItemIds,
        user?.name ?? 'Staff'
      );
      setDailyChecks(all);
      if (updated.length > 0) {
        void fsSaveDailyChecksBatch(updated).catch(handleDbWriteError);
      }
    },
    [user?.name, handleDbWriteError]
  );

  const createLeaveApplication = useCallback(
    (input: Omit<LeaveApplication, 'id' | 'status' | 'createdAt'>) => {
      const created = submitLeaveApplication(input);
      setLeaveApplications(getLeaveApplications());
      void fsSaveLeaveApplication(created).catch(handleDbWriteError);
      return created;
    },
    [handleDbWriteError]
  );

  const updateLeaveStatus = useCallback(
    (id: string, status: LeaveApprovalStatus, reviewNote = '') => {
      const res = reviewLeaveApplication(
        id,
        status,
        user?.name ?? 'Admin',
        reviewNote
      );
      setLeaveApplications(res.applications);
      if (res.updatedApp) {
        void fsSaveLeaveApplication(res.updatedApp).catch(handleDbWriteError);
      }
      if (res.attendanceUpdated) {
        setAttendance(getAttendanceRecords());
        if (res.newAttendanceRecords.length > 0) {
          void fsSaveAttendanceBatch(res.newAttendanceRecords).catch(
            handleDbWriteError
          );
        }
      }
    },
    [user?.name, handleDbWriteError]
  );

  const removeLeaveApplication = useCallback(
    (id: string) => {
      const next = deleteLeaveApplication(id);
      setLeaveApplications(next);
      void fsDeleteLeaveApplication(id).catch(handleDbWriteError);
    },
    [handleDbWriteError]
  );

  const recordFineTransaction = useCallback(
    (
      studentId: string,
      addPaidAmount: number,
      addWaivedAmount: number,
      note = ''
    ) => {
      const { all, updatedRecord } = upsertFineAdjustment(
        studentId,
        addPaidAmount,
        addWaivedAmount,
        note
      );
      setFineAdjustments(all);
      void fsSaveFineAdjustment(updatedRecord).catch(handleDbWriteError);
    },
    [handleDbWriteError]
  );

  const resetFineLedger = useCallback(() => {
    clearAllFineAdjustments();
    setFineAdjustments([]);
    void fsClearFineAdjustments().catch(handleDbWriteError);
  }, [handleDbWriteError]);

  const updateSchoolSettings = useCallback(
    (next: SchoolSettings) => {
      const saved = saveSettings(next);
      setSettings(saved);
      void fsSaveSettings(saved).catch(handleDbWriteError);
    },
    [handleDbWriteError]
  );

  const createStaffAccount = useCallback(
    (acc: Omit<StoredAccount, 'id' | 'createdAt'>) => {
      const created = addAccount(acc);
      setAccounts(getAccounts());
      void fsSaveAccount(created).catch(handleDbWriteError);
    },
    [handleDbWriteError]
  );

  const updateStaffAccount = useCallback(
    (id: string, patch: Partial<Omit<StoredAccount, 'id' | 'createdAt'>>) => {
      const updated = updateAccount(id, patch);
      setAccounts(getAccounts());
      void fsSaveAccount(updated).catch(handleDbWriteError);
      if (user?.id === updated.id) {
        const nextSession: AppUser = {
          id: updated.id,
          name: updated.name,
          email: updated.email,
          role: updated.role,
          studentId: updated.studentId,
          permissions: updated.permissions,
          createdAt: updated.createdAt,
        };
        localStorage.setItem('ssa_session_v1', JSON.stringify(nextSession));
        setUser(nextSession);
      }
    },
    [handleDbWriteError, user?.id]
  );

  const removeStaffAccount = useCallback(
    (id: string) => {
      deleteAccount(id);
      setAccounts(getAccounts());
      void fsDeleteAccount(id).catch(handleDbWriteError);
    },
    [handleDbWriteError]
  );

  const resetAttendanceLogs = useCallback(() => {
    clearAllAttendance();
    setAttendance([]);
    void fsClearAttendance().catch(handleDbWriteError);
  }, [handleDbWriteError]);

  const resetAllData = useCallback(() => {
    clearAllRecords();
    setStudents([]);
    setAttendance([]);
    setDailyChecks([]);
    setLeaveApplications([]);
    setFineAdjustments([]);
    void fsClearAllRecords().catch(handleDbWriteError);
  }, [handleDbWriteError]);

  const factoryResetEverything = useCallback(async () => {
    const defSettings = resetFactoryAll();
    setSettings(defSettings);
    setStudents([]);
    setAttendance([]);
    setDailyChecks([]);
    setLeaveApplications([]);
    setFineAdjustments([]);
    await fsResetEverything(defSettings).catch(handleDbWriteError);
  }, [handleDbWriteError]);

  const exportBackupPayload = useCallback((): FullBackupPayload => {
    return createFullBackupPayload();
  }, []);

  const restoreBackup = useCallback(
    async (payload: FullBackupPayload) => {
      const applied = applyBackupPayload(payload);
      setSettings(applied.settings);
      setAccounts(applied.accounts);
      setStudents(applied.students);
      setAttendance(applied.attendance);
      setDailyChecks(applied.dailyChecks);
      setLeaveApplications(applied.leaveApplications);
      setFineAdjustments(applied.fineAdjustments);
      await fsRestoreFullBackup({ ...payload, data: applied }).catch(handleDbWriteError);
    },
    [handleDbWriteError]
  );

  const connectNewGmail = useCallback(
    (opts: {
      gmail: string;
      adminName?: string;
      adminPassword?: string;
      linkAsAdminLogin: boolean;
      updateSchoolEmail: boolean;
    }) => {
      const cleanGmail = opts.gmail.trim().toLowerCase();
      if (!cleanGmail) return;

      const currentSettings = getSettings();
      const nextSettings = saveSettings({
        ...currentSettings,
        connectedGmail: cleanGmail,
        schoolEmail: opts.updateSchoolEmail ? cleanGmail : currentSettings.schoolEmail,
      });
      setSettings(nextSettings);
      void fsSaveSettings(nextSettings).catch(handleDbWriteError);

      if (opts.linkAsAdminLogin) {
        const { accounts: nextAccounts, updatedAccount } = upsertAdminGmailAccount(
          cleanGmail,
          opts.adminName,
          opts.adminPassword
        );
        setAccounts(nextAccounts);
        void fsSaveAccount(updatedAccount).catch(handleDbWriteError);

        if (user?.role === 'admin') {
          const updatedSession: AppUser = {
            id: updatedAccount.id,
            name: updatedAccount.name,
            email: updatedAccount.email,
            role: updatedAccount.role,
            studentId: updatedAccount.studentId,
            createdAt: updatedAccount.createdAt,
          };
          localStorage.setItem('ssa_session_v1', JSON.stringify(updatedSession));
          setUser(updatedSession);
        }
      }
    },
    [handleDbWriteError, user?.role]
  );

  const connectGoogleAccountPopup = useCallback(async () => {
    const result = await signInWithPopup(auth, googleProvider);
    const email = (result.user.email || '').trim().toLowerCase();
    const displayName = result.user.displayName || '';
    if (!email) {
      throw new Error('NO_EMAIL_RETURNED');
    }
    connectNewGmail({
      gmail: email,
      adminName: displayName,
      linkAsAdminLogin: true,
      updateSchoolEmail: true,
    });
    return { email, displayName };
  }, [connectNewGmail]);

  const requestPrint = useCallback((options: PrintJobOptions) => {
    void attemptNativePrint().then((nativeTriggered) => {
      if (!nativeTriggered) {
        setActivePrintJob(options);
      }
    });
  }, []);

  const t = useMemo(() => getT(lang), [lang]);

  const contextValue = useMemo<AppContextValue>(
    () => ({
      user,
      lang,
      t,
      activeTab,
      students,
      attendance,
      dailyChecks,
      leaveApplications,
      fineAdjustments,
      settings,
      accounts,
      dbPermissionError,
      dismissDbPermissionError,
      setLang,
      toggleLang,
      setActiveTab,
      login,
      loginStudentById,
      quickLogin,
      logout,
      createOrUpdateStudent,
      removeStudent,
      scanStudentQR,
      scanStudentFace,
      markManual,
      markVisiblePresent,
      finalizeDayAbsent,
      saveDailyCheck,
      markVisibleAllChecked,
      createLeaveApplication,
      updateLeaveStatus,
      removeLeaveApplication,
      recordFineTransaction,
      resetFineLedger,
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
      requestPrint,
    }),
    [
      user,
      lang,
      t,
      activeTab,
      students,
      attendance,
      dailyChecks,
      leaveApplications,
      fineAdjustments,
      settings,
      accounts,
      dbPermissionError,
      dismissDbPermissionError,
      setLang,
      toggleLang,
      login,
      loginStudentById,
      quickLogin,
      logout,
      createOrUpdateStudent,
      removeStudent,
      scanStudentQR,
      scanStudentFace,
      markManual,
      markVisiblePresent,
      finalizeDayAbsent,
      saveDailyCheck,
      markVisibleAllChecked,
      createLeaveApplication,
      updateLeaveStatus,
      removeLeaveApplication,
      recordFineTransaction,
      resetFineLedger,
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
      requestPrint,
    ]
  );

  return (
    <AppContext.Provider value={contextValue}>
      {children}
      {activePrintJob && (
        <PrintPreviewModal
          job={activePrintJob}
          lang={lang}
          onClose={() => setActivePrintJob(null)}
        />
      )}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
