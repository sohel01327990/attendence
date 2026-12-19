import type { ActiveTab, AppUser, UserRole } from '../types/attendance';

export interface PermissionOption {
  id: ActiveTab;
  labelEn: string;
  labelBn: string;
  rolesHint: 'staff' | 'student' | 'both';
}

export const STAFF_PERMISSION_OPTIONS: PermissionOption[] = [
  { id: 'dashboard', labelEn: 'Dashboard', labelBn: 'ড্যাশবোর্ড', rolesHint: 'staff' },
  { id: 'scanner', labelEn: 'Live Scanner (QR & Face)', labelBn: 'লাইভ স্ক্যানার (QR ও Face)', rolesHint: 'staff' },
  { id: 'manual', labelEn: 'Manual Roll Call', labelBn: 'ম্যানুয়াল হাজিরা', rolesHint: 'staff' },
  { id: 'dailyCheck', labelEn: 'Daily Check', labelBn: 'দৈনিক পরিদর্শন', rolesHint: 'staff' },
  { id: 'leave', labelEn: 'Leave Application', labelBn: 'ছুটির আবেদন', rolesHint: 'both' },
  { id: 'fine', labelEn: 'Fine Taka', labelBn: 'জরিমানা হিসাব', rolesHint: 'staff' },
  { id: 'students', labelEn: 'Students & ID Cards', labelBn: 'শিক্ষার্থী ও আইডি কার্ড', rolesHint: 'staff' },
  { id: 'reports', labelEn: 'Reports', labelBn: 'রিপোর্ট', rolesHint: 'staff' },
  { id: 'finalReport', labelEn: 'FINAL REPORT', labelBn: 'চূড়ান্ত রিপোর্ট', rolesHint: 'staff' },
  { id: 'settings', labelEn: 'Settings & Admin', labelBn: 'সেটিংস ও অ্যাডমিন', rolesHint: 'staff' },
];

export const STUDENT_PERMISSION_OPTIONS: PermissionOption[] = [
  { id: 'portal', labelEn: 'My Attendance & ID', labelBn: 'আমার উপস্থিতি ও আইডি', rolesHint: 'student' },
  { id: 'leave', labelEn: 'Leave Application', labelBn: 'ছুটির আবেদন', rolesHint: 'both' },
];

const VALID_TABS = new Set<ActiveTab>([
  'dashboard',
  'scanner',
  'manual',
  'dailyCheck',
  'leave',
  'fine',
  'students',
  'reports',
  'finalReport',
  'settings',
  'portal',
]);

export const DEFAULT_PERMISSIONS_BY_ROLE: Record<UserRole, ActiveTab[]> = {
  admin: [
    'dashboard',
    'scanner',
    'manual',
    'dailyCheck',
    'leave',
    'fine',
    'students',
    'reports',
    'finalReport',
    'settings',
  ],
  teacher: [
    'dashboard',
    'scanner',
    'manual',
    'dailyCheck',
    'leave',
    'fine',
    'students',
    'reports',
    'finalReport',
  ],
  student: ['portal', 'leave'],
};

export function getPermissionOptionsForRole(role: UserRole): PermissionOption[] {
  return role === 'student' ? STUDENT_PERMISSION_OPTIONS : STAFF_PERMISSION_OPTIONS;
}

export function getEffectivePermissions(user: AppUser | null): ActiveTab[] {
  if (!user) return [];
  if (Array.isArray(user.permissions)) {
    return user.permissions.filter((tab) => VALID_TABS.has(tab));
  }
  return DEFAULT_PERMISSIONS_BY_ROLE[user.role] ?? [];
}

export function userHasTabAccess(user: AppUser | null, tab: ActiveTab): boolean {
  if (!user) return false;
  return getEffectivePermissions(user).includes(tab);
}

export function getFirstAllowedTab(user: AppUser | null): ActiveTab {
  if (!user) return 'dashboard';
  const perms = getEffectivePermissions(user);
  if (user.role === 'student') {
    if (perms.includes('portal')) return 'portal';
    return perms[0] ?? 'portal';
  }
  if (user.role === 'teacher' && perms.includes('scanner')) return 'scanner';
  if (perms.includes('dashboard')) return 'dashboard';
  return perms[0] ?? 'dashboard';
}
