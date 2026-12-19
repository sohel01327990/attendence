import React, { useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckSquare,
  ClipboardCheck,
  FileBarChart2,
  FilePlus2,
  FileSpreadsheet,
  Globe,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Mail,
  MapPin,
  Menu,
  QrCode,
  Settings as SettingsIcon,
  Users,
  X,
} from 'lucide-react';
import { SCHOOL_CREST_URL } from '../constants/assets';
import { userHasTabAccess } from '../constants/permissions';
import { useApp } from '../contexts/AppContext';
import type { ActiveTab } from '../types/attendance';

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const {
    user,
    lang,
    t,
    activeTab,
    setActiveTab,
    toggleLang,
    logout,
    settings,
    dbPermissionError,
    dismissDbPermissionError,
  } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const schoolDisplayName = lang === 'bn' ? settings.schoolNameBn : settings.schoolName;
  const logoSrc = settings.schoolLogoUrl || SCHOOL_CREST_URL;

  const roleDisplay =
    user?.role === 'admin'
      ? t.adminRole
      : user?.role === 'teacher'
        ? t.teacherRole
        : t.studentRole;

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    roles: Array<'admin' | 'teacher' | 'student'>;
    enabled?: boolean;
  }> = [
    { id: 'portal', label: t.nav.portal, icon: GraduationCap, roles: ['student'] },
    {
      id: 'dashboard',
      label: t.nav.dashboard,
      icon: LayoutDashboard,
      roles: ['admin', 'teacher'],
    },
    {
      id: 'scanner',
      label: t.nav.scanner,
      icon: QrCode,
      roles: ['admin', 'teacher'],
    },
    {
      id: 'manual',
      label: t.nav.manual,
      icon: ClipboardCheck,
      roles: ['admin', 'teacher'],
    },
    {
      id: 'dailyCheck',
      label: t.nav.dailyCheck,
      icon: CheckSquare,
      roles: ['admin', 'teacher'],
      enabled: settings.dailyCheckEnabled !== false,
    },
    {
      id: 'leave',
      label: t.nav.leave,
      icon: FilePlus2,
      roles: ['admin', 'teacher', 'student'],
      enabled: settings.leaveModuleEnabled !== false,
    },
    {
      id: 'fine',
      label: t.nav.fine,
      icon: Banknote,
      roles: ['admin', 'teacher'],
      enabled: settings.fineModuleEnabled !== false,
    },
    {
      id: 'students',
      label: t.nav.students,
      icon: Users,
      roles: ['admin', 'teacher'],
    },
    {
      id: 'reports',
      label: t.nav.reports,
      icon: FileBarChart2,
      roles: ['admin', 'teacher'],
    },
    {
      id: 'finalReport',
      label: t.nav.finalReport,
      icon: FileSpreadsheet,
      roles: ['admin', 'teacher'],
    },
    {
      id: 'settings',
      label: t.nav.settings,
      icon: SettingsIcon,
      roles: ['admin'],
    },
  ];

  const visibleNav = navItems.filter(
    (item) => item.enabled !== false && userHasTabAccess(user, item.id)
  );

  const currentNavLabel =
    visibleNav.find((n) => n.id === activeTab)?.label ??
    (user?.role === 'student' ? t.nav.portal : t.nav.dashboard);

  const handleSelectTab = (id: ActiveTab) => {
    setActiveTab(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#FFFFFF] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-60 xl:w-64 lg:shrink-0 bg-[#F4C500] border-r border-slate-200 sticky top-0 h-screen">
        <div className="px-5 h-[72px] bg-[#5BBED5] border-b border-cyan-700/20 flex items-center justify-center shrink-0">
          <img
            src={logoSrc}
            alt={schoolDisplayName}
            referrerPolicy="no-referrer"
            className="h-12 w-auto max-w-[180px] rounded-lg object-contain bg-white/95 p-0.5 shadow-2xs"
          />
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-white text-emerald-900 font-semibold border border-amber-700/20 shadow-2xs'
                    : 'text-slate-900 font-medium hover:bg-black/10 hover:text-slate-950 border border-transparent'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-emerald-700' : 'text-slate-800/80'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-amber-700/20 space-y-3">
          <button
            type="button"
            onClick={toggleLang}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-amber-700/20 bg-white/85 hover:bg-white text-xs font-medium text-slate-900 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Globe className="w-3.5 h-3.5 text-emerald-700" />
              <span>{lang === 'bn' ? 'ভাষা: বাংলা' : 'Language: English'}</span>
            </span>
            <span className="font-semibold text-emerald-800">
              {t.common.languageSwitch}
            </span>
          </button>

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-950 truncate">
                {user?.name}
              </div>
              <div className="text-[11px] font-medium text-slate-900/75 truncate">
                {roleDisplay}
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              title={t.signOut}
              className="p-2 rounded-lg text-slate-900 hover:text-red-800 hover:bg-white/70 transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Compact Header (<= 15% viewport height) */}
      <header className="no-print lg:hidden sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-3 sm:px-4 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={logoSrc}
            alt={schoolDisplayName}
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-md object-cover border border-slate-200 shrink-0 bg-white"
          />
          <span className="text-sm font-bold text-slate-900 truncate">
            {currentNavLabel}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleLang}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 whitespace-nowrap cursor-pointer"
          >
            {t.common.languageSwitch}
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle Menu"
            className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Mobile Slide-down Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="no-print lg:hidden fixed inset-0 top-14 z-40 bg-slate-900/30 backdrop-blur-[1px]"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="bg-[#F4C500] border-b border-amber-700/25 p-3 space-y-1 shadow-md max-h-[calc(100dvh-3.5rem)] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {visibleNav.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm ${
                    active
                      ? 'bg-white text-emerald-900 font-semibold border border-amber-700/20 shadow-2xs'
                      : 'text-slate-900 font-medium hover:bg-black/10'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-emerald-700' : 'text-slate-800/80'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
            <div className="pt-2 mt-2 border-t border-amber-700/20 flex items-center justify-between px-2 py-1">
              <div className="text-xs font-semibold text-slate-950">
                {user?.name} · {roleDisplay}
              </div>
              <button
                type="button"
                onClick={logout}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-800 px-2.5 py-1.5 rounded-lg bg-white/75 hover:bg-white"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{t.signOut}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col bg-[#FFFFFF]">
        {/* Desktop Top Fixed School Header */}
        <header className="no-print hidden lg:flex sticky top-0 z-30 flex-col items-center justify-center px-8 h-[72px] bg-[#5BBED5] border-b border-cyan-700/20 shrink-0 text-center">
          <div className="text-lg font-bold text-slate-950 truncate max-w-full leading-tight">
            {schoolDisplayName}
          </div>
          <div className="flex items-center justify-center gap-4 text-xs font-medium text-slate-900 mt-1 max-w-full truncate">
            {settings.schoolAddress && (
              <span className="inline-flex items-center gap-1.5 truncate">
                <MapPin className="w-3.5 h-3.5 text-slate-800 shrink-0" />
                <span className="truncate">{settings.schoolAddress}</span>
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 shrink-0 font-semibold text-slate-950">
              <Mail className="w-3.5 h-3.5 text-slate-800 shrink-0" />
              <span>{settings.schoolEmail || 'info@dhakamodel.edu.bd'}</span>
            </span>
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-5 lg:p-6 xl:p-8 max-w-[1440px] w-full min-w-0 mx-auto relative">
          {/* Centered Software-Wide School Logo Watermark */}
          <div
            aria-hidden="true"
            className="pointer-events-none select-none fixed inset-0 lg:left-60 xl:left-64 print:left-0 z-0 flex items-center justify-center overflow-hidden print:opacity-50"
          >
            <img
              src={logoSrc}
              alt=""
              referrerPolicy="no-referrer"
              className="w-64 h-64 sm:w-80 sm:h-80 lg:w-96 lg:h-96 object-contain opacity-[0.13] mix-blend-multiply brightness-105 contrast-110"
            />
          </div>

          {dbPermissionError && (
            <div className="no-print mb-5 flex items-start justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">
                    {lang === 'bn'
                      ? 'Firebase Firestore পারমিশন বন্ধ আছে:'
                      : 'Firebase Firestore rules are blocking sync:'}
                  </span>{' '}
                  {lang === 'bn'
                    ? 'Firebase Console → Firestore Database → Rules থেকে পড়া ও লেখার অনুমতি (allow read, write: if true;) সেট করুন যাতে সব ডিভাইসে তথ্য সিঙ্ক হয়।'
                    : 'Enable read/write access in Firebase Console → Firestore Database → Rules so data syncs across devices.'}
                </div>
              </div>
              <button
                type="button"
                onClick={dismissDbPermissionError}
                className="p-1 rounded hover:bg-amber-200/60 text-amber-800 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {children}
        </main>
      </div>
    </div>
  );
}
