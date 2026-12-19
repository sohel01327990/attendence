import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  setDoc,
  writeBatch,
  type DocumentData,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  AttendanceRecord,
  DailyCheckRecord,
  FineAdjustmentRecord,
  FullBackupPayload,
  LeaveApplication,
  SchoolSettings,
  StoredAccount,
  Student,
} from '../types/attendance';
import { db } from './firebase';
import {
  cacheAccounts,
  cacheAttendance,
  cacheDailyChecks,
  cacheFineAdjustments,
  cacheLeaveApplications,
  cacheSettings,
  cacheStudents,
  getAccounts,
  getAttendanceRecords,
  getDailyChecks,
  getFineAdjustments,
  getLeaveApplications,
  getSettings,
  getStudents,
} from './storageService';

const COLLECTIONS = {
  CONFIG: 'app_config',
  SETTINGS_DOC: 'school_settings',
  ACCOUNTS: 'accounts',
  STUDENTS: 'students',
  ATTENDANCE: 'attendance',
  DAILY_CHECKS: 'daily_checks',
  LEAVE_APPS: 'leave_applications',
  FINE_ADJ: 'fine_adjustments',
} as const;

const BOOTSTRAP_FLAG_KEY = 'ssa_fs_bootstrapped_v1';

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

async function commitSetBatches<T extends object>(
  colName: string,
  items: T[],
  getId: (item: T) => string
): Promise<void> {
  if (items.length === 0) return;
  const CHUNK = 400;
  for (let i = 0; i < items.length; i += CHUNK) {
    const batch = writeBatch(db);
    const slice = items.slice(i, i + CHUNK);
    for (const item of slice) {
      batch.set(
        doc(db, colName, getId(item)),
        stripUndefined(item) as unknown as DocumentData
      );
    }
    await batch.commit();
  }
}

async function commitDeleteIds(colName: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const CHUNK = 400;
  for (let i = 0; i < ids.length; i += CHUNK) {
    const batch = writeBatch(db);
    for (const id of ids.slice(i, i + CHUNK)) {
      batch.delete(doc(db, colName, id));
    }
    await batch.commit();
  }
}

async function clearFirestoreCollection(colName: string): Promise<void> {
  const snap = await getDocs(collection(db, colName));
  const ids = snap.docs.map((d) => d.id);
  await commitDeleteIds(colName, ids);
}

// ---------- WRITE HELPERS ----------

export async function fsSaveSettings(settings: SchoolSettings): Promise<void> {
  await setDoc(
    doc(db, COLLECTIONS.CONFIG, COLLECTIONS.SETTINGS_DOC),
    stripUndefined(settings)
  );
}

export async function fsSaveAccount(account: StoredAccount): Promise<void> {
  await setDoc(doc(db, COLLECTIONS.ACCOUNTS, account.id), stripUndefined(account));
}

export async function fsDeleteAccount(id: string): Promise<void> {
  await deleteDoc(doc(db, COLLECTIONS.ACCOUNTS, id));
}

export async function fsSaveStudent(student: Student): Promise<void> {
  await setDoc(doc(db, COLLECTIONS.STUDENTS, student.id), stripUndefined(student));
}

export async function fsDeleteStudentCascade(
  studentDocId: string,
  attendanceIds: string[]
): Promise<void> {
  await deleteDoc(doc(db, COLLECTIONS.STUDENTS, studentDocId));
  await commitDeleteIds(COLLECTIONS.ATTENDANCE, attendanceIds);
}

export async function fsSaveAttendance(record: AttendanceRecord): Promise<void> {
  await setDoc(doc(db, COLLECTIONS.ATTENDANCE, record.id), stripUndefined(record));
}

export async function fsSaveAttendanceBatch(records: AttendanceRecord[]): Promise<void> {
  await commitSetBatches(COLLECTIONS.ATTENDANCE, records, (r) => r.id);
}

export async function fsClearAttendance(): Promise<void> {
  await clearFirestoreCollection(COLLECTIONS.ATTENDANCE);
}

export async function fsSaveDailyCheck(record: DailyCheckRecord): Promise<void> {
  await setDoc(doc(db, COLLECTIONS.DAILY_CHECKS, record.id), stripUndefined(record));
}

export async function fsSaveDailyChecksBatch(records: DailyCheckRecord[]): Promise<void> {
  await commitSetBatches(COLLECTIONS.DAILY_CHECKS, records, (r) => r.id);
}

export async function fsSaveLeaveApplication(app: LeaveApplication): Promise<void> {
  await setDoc(doc(db, COLLECTIONS.LEAVE_APPS, app.id), stripUndefined(app));
}

export async function fsDeleteLeaveApplication(id: string): Promise<void> {
  await deleteDoc(doc(db, COLLECTIONS.LEAVE_APPS, id));
}

export async function fsSaveFineAdjustment(adj: FineAdjustmentRecord): Promise<void> {
  await setDoc(doc(db, COLLECTIONS.FINE_ADJ, adj.studentId), stripUndefined(adj));
}

export async function fsClearFineAdjustments(): Promise<void> {
  await clearFirestoreCollection(COLLECTIONS.FINE_ADJ);
}

export async function fsClearAllRecords(): Promise<void> {
  localStorage.setItem(BOOTSTRAP_FLAG_KEY, '1');
  await Promise.all([
    clearFirestoreCollection(COLLECTIONS.STUDENTS),
    clearFirestoreCollection(COLLECTIONS.ATTENDANCE),
    clearFirestoreCollection(COLLECTIONS.DAILY_CHECKS),
    clearFirestoreCollection(COLLECTIONS.LEAVE_APPS),
    clearFirestoreCollection(COLLECTIONS.FINE_ADJ),
  ]);
}

export async function fsResetEverything(defaultSettings: SchoolSettings): Promise<void> {
  await fsClearAllRecords();
  await fsSaveSettings(defaultSettings);
}

export async function fsRestoreFullBackup(payload: FullBackupPayload): Promise<void> {
  localStorage.setItem(BOOTSTRAP_FLAG_KEY, '1');
  await Promise.all([
    clearFirestoreCollection(COLLECTIONS.STUDENTS),
    clearFirestoreCollection(COLLECTIONS.ATTENDANCE),
    clearFirestoreCollection(COLLECTIONS.DAILY_CHECKS),
    clearFirestoreCollection(COLLECTIONS.LEAVE_APPS),
    clearFirestoreCollection(COLLECTIONS.FINE_ADJ),
    clearFirestoreCollection(COLLECTIONS.ACCOUNTS),
  ]);

  await Promise.all([
    fsSaveSettings(payload.data.settings),
    commitSetBatches(COLLECTIONS.ACCOUNTS, payload.data.accounts, (a) => a.id),
    commitSetBatches(COLLECTIONS.STUDENTS, payload.data.students, (s) => s.id),
    commitSetBatches(COLLECTIONS.ATTENDANCE, payload.data.attendance, (r) => r.id),
    commitSetBatches(COLLECTIONS.DAILY_CHECKS, payload.data.dailyChecks, (r) => r.id),
    commitSetBatches(COLLECTIONS.LEAVE_APPS, payload.data.leaveApplications, (a) => a.id),
    commitSetBatches(COLLECTIONS.FINE_ADJ, payload.data.fineAdjustments, (f) => f.studentId),
  ]);
}

// ---------- REAL-TIME SUBSCRIPTION ----------

export interface DatabaseSyncCallbacks {
  onSettings: (settings: SchoolSettings) => void;
  onAccounts: (accounts: StoredAccount[]) => void;
  onStudents: (students: Student[]) => void;
  onAttendance: (records: AttendanceRecord[]) => void;
  onDailyChecks: (records: DailyCheckRecord[]) => void;
  onLeaveApplications: (apps: LeaveApplication[]) => void;
  onFineAdjustments: (list: FineAdjustmentRecord[]) => void;
  onSyncError?: (message: string) => void;
}

export function subscribeToDatabase(callbacks: DatabaseSyncCallbacks): Unsubscribe {
  const unsubscribers: Unsubscribe[] = [];
  let settingsBootstrapped = false;
  let accountsBootstrapped = false;
  const alreadyBootstrapped = localStorage.getItem(BOOTSTRAP_FLAG_KEY) === '1';
  let studentsMigrated = alreadyBootstrapped;
  let attendanceMigrated = alreadyBootstrapped;
  let dailyChecksMigrated = alreadyBootstrapped;
  let leavesMigrated = alreadyBootstrapped;
  let finesMigrated = alreadyBootstrapped;

  const handleError = (err: unknown) => {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'permission-denied' && callbacks.onSyncError) {
      callbacks.onSyncError('FIRESTORE_PERMISSION_DENIED');
    }
  };

  // 1. Settings listener
  unsubscribers.push(
    onSnapshot(
      doc(db, COLLECTIONS.CONFIG, COLLECTIONS.SETTINGS_DOC),
      (snap) => {
        if (!snap.exists()) {
          if (!settingsBootstrapped) {
            settingsBootstrapped = true;
            const current = getSettings();
            void fsSaveSettings(current).catch(handleError);
          }
          return;
        }
        const normalized = cacheSettings(snap.data() as Partial<SchoolSettings>);
        callbacks.onSettings(normalized);
      },
      handleError
    )
  );

  // 2. Accounts listener
  unsubscribers.push(
    onSnapshot(
      collection(db, COLLECTIONS.ACCOUNTS),
      (snap) => {
        if (snap.empty) {
          if (!accountsBootstrapped) {
            accountsBootstrapped = true;
            const localAccounts = getAccounts();
            void commitSetBatches(COLLECTIONS.ACCOUNTS, localAccounts, (a) => a.id).catch(
              handleError
            );
          }
          return;
        }
        const remote = snap.docs.map((d) => d.data() as StoredAccount);
        cacheAccounts(remote);
        callbacks.onAccounts(remote);
      },
      handleError
    )
  );

  // 3. Students listener
  unsubscribers.push(
    onSnapshot(
      collection(db, COLLECTIONS.STUDENTS),
      (snap) => {
        if (snap.empty && !studentsMigrated) {
          studentsMigrated = true;
          localStorage.setItem(BOOTSTRAP_FLAG_KEY, '1');
          const local = getStudents();
          if (local.length > 0) {
            void commitSetBatches(COLLECTIONS.STUDENTS, local, (s) => s.id).catch(handleError);
            return;
          }
        }
        studentsMigrated = true;
        const remote = snap.docs.map((d) => d.data() as Student);
        cacheStudents(remote);
        callbacks.onStudents(remote);
      },
      handleError
    )
  );

  // 4. Attendance listener
  unsubscribers.push(
    onSnapshot(
      collection(db, COLLECTIONS.ATTENDANCE),
      (snap) => {
        if (snap.empty && !attendanceMigrated) {
          attendanceMigrated = true;
          localStorage.setItem(BOOTSTRAP_FLAG_KEY, '1');
          const local = getAttendanceRecords();
          if (local.length > 0) {
            void commitSetBatches(COLLECTIONS.ATTENDANCE, local, (r) => r.id).catch(handleError);
            return;
          }
        }
        attendanceMigrated = true;
        const remote = snap.docs
          .map((d) => d.data() as AttendanceRecord)
          .sort((a, b) => `${b.date} ${b.scanTime}`.localeCompare(`${a.date} ${a.scanTime}`));
        cacheAttendance(remote);
        callbacks.onAttendance(remote);
      },
      handleError
    )
  );

  // 5. Daily Checks listener
  unsubscribers.push(
    onSnapshot(
      collection(db, COLLECTIONS.DAILY_CHECKS),
      (snap) => {
        if (snap.empty && !dailyChecksMigrated) {
          dailyChecksMigrated = true;
          localStorage.setItem(BOOTSTRAP_FLAG_KEY, '1');
          const local = getDailyChecks();
          if (local.length > 0) {
            void commitSetBatches(COLLECTIONS.DAILY_CHECKS, local, (r) => r.id).catch(handleError);
            return;
          }
        }
        dailyChecksMigrated = true;
        const remote = snap.docs
          .map((d) => d.data() as DailyCheckRecord)
          .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
        cacheDailyChecks(remote);
        callbacks.onDailyChecks(remote);
      },
      handleError
    )
  );

  // 6. Leave Applications listener
  unsubscribers.push(
    onSnapshot(
      collection(db, COLLECTIONS.LEAVE_APPS),
      (snap) => {
        if (snap.empty && !leavesMigrated) {
          leavesMigrated = true;
          localStorage.setItem(BOOTSTRAP_FLAG_KEY, '1');
          const local = getLeaveApplications();
          if (local.length > 0) {
            void commitSetBatches(COLLECTIONS.LEAVE_APPS, local, (a) => a.id).catch(handleError);
            return;
          }
        }
        leavesMigrated = true;
        const remote = snap.docs
          .map((d) => d.data() as LeaveApplication)
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        cacheLeaveApplications(remote);
        callbacks.onLeaveApplications(remote);
      },
      handleError
    )
  );

  // 7. Fine Adjustments listener
  unsubscribers.push(
    onSnapshot(
      collection(db, COLLECTIONS.FINE_ADJ),
      (snap) => {
        if (snap.empty && !finesMigrated) {
          finesMigrated = true;
          localStorage.setItem(BOOTSTRAP_FLAG_KEY, '1');
          const local = getFineAdjustments();
          if (local.length > 0) {
            void commitSetBatches(COLLECTIONS.FINE_ADJ, local, (f) => f.studentId).catch(
              handleError
            );
            return;
          }
        }
        finesMigrated = true;
        const remote = snap.docs.map((d) => d.data() as FineAdjustmentRecord);
        cacheFineAdjustments(remote);
        callbacks.onFineAdjustments(remote);
      },
      handleError
    )
  );

  return () => {
    for (const unsub of unsubscribers) {
      unsub();
    }
  };
}
