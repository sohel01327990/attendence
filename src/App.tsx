import { Suspense, lazy, useState } from 'react';
import { Globe, LogIn } from 'lucide-react';
import { AppShell } from './components/AppShell';
import { LoginScreen } from './components/LoginScreen';
import { SCHOOL_CREST_URL } from './constants/assets';
import { userHasTabAccess } from './constants/permissions';
import { AppProvider, useApp } from './contexts/AppContext';

const DashboardView = lazy(() =>
  import('./components/DashboardView').then((m) => ({ default: m.DashboardView }))
);
const LiveScannerView = lazy(() =>
  import('./components/LiveScannerView').then((m) => ({ default: m.LiveScannerView }))
);
const ManualAttendanceView = lazy(() =>
  import('./components/ManualAttendanceView').then((m) => ({
    default: m.ManualAttendanceView,
  }))
);
const DailyCheckView = lazy(() =>
  import('./components/DailyCheckView').then((m) => ({ default: m.DailyCheckView }))
);
const LeaveApplicationView = lazy(() =>
  import('./components/LeaveApplicationView').then((m) => ({
    default: m.LeaveApplicationView,
  }))
);
const FineTakaView = lazy(() =>
  import('./components/FineTakaView').then((m) => ({ default: m.FineTakaView }))
);
const StudentsView = lazy(() =>
  import('./components/StudentsView').then((m) => ({ default: m.StudentsView }))
);
const ReportsView = lazy(() =>
  import('./components/ReportsView').then((m) => ({ default: m.ReportsView }))
);
const FinalReportView = lazy(() =>
  import('./components/FinalReportView').then((m) => ({ default: m.FinalReportView }))
);
const SettingsView = lazy(() =>
  import('./components/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const StudentPortalView = lazy(() =>
  import('./components/StudentPortalView').then((m) => ({
    default: m.StudentPortalView,
  }))
);

function getInitialScannerLaunch(): { active: boolean; mode: 'qr' | 'face' } {
  if (typeof window === 'undefined') return { active: false, mode: 'qr' };
  const params = new URLSearchParams(window.location.search);
  const view = (params.get('view') || params.get('kiosk') || '').toLowerCase();
  const mode = params.get('mode')?.toLowerCase() === 'face' ? 'face' : 'qr';
  return {
    active: view === 'scanner',
    mode,
  };
}

function ViewFallback() {
  const { t } = useApp();
  return (
    <div className="py-16 flex items-center justify-center text-xs font-medium text-slate-400">
      {t.common.loading}
    </div>
  );
}

function MainRouter() {
  const { user, lang, t, toggleLang, settings, activeTab } = useApp();
  const [scannerLaunch, setScannerLaunch] = useState(getInitialScannerLaunch);

  const handleExitKiosk = () => {
    setScannerLaunch({ active: false, mode: 'qr' });
    if (typeof window !== 'undefined') {
      const cleanUrl = `${window.location.origin}${window.location.pathname}`;
      window.history.replaceState({}, '', cleanUrl);
    }
  };

  // Direct mobile scanner link (?view=scanner or ?view=scanner&mode=face)
  // opens QR & Face scanners immediately without requiring login first.
  if (!user && scannerLaunch.active) {
    const schoolDisplayName =
      lang === 'bn' ? settings.schoolNameBn : settings.schoolName;
    const logoSrc = settings.schoolLogoUrl || SCHOOL_CREST_URL;

    return (
      <div className="min-h-screen bg-[#FFFFFF] flex flex-col">
        <header className="no-print sticky top-0 z-30 h-14 bg-[#5BBED5] border-b border-cyan-700/20 px-3 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={logoSrc}
              alt={schoolDisplayName}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-md object-contain bg-white/95 p-0.5 shrink-0"
            />
            <span className="text-sm sm:text-base font-bold text-slate-950 truncate">
              {schoolDisplayName}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/90 hover:bg-white text-xs font-semibold text-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5 text-emerald-700" />
              <span>{t.common.languageSwitch}</span>
            </button>
            <button
              type="button"
              onClick={handleExitKiosk}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'লগইন' : 'Login'}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-5 lg:p-6 max-w-[1440px] w-full min-w-0 mx-auto">
          <Suspense fallback={<ViewFallback />}>
            <LiveScannerView initialMode={scannerLaunch.mode} />
          </Suspense>
        </main>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  return (
    <AppShell>
      <Suspense fallback={<ViewFallback />}>
        {activeTab === 'portal' && userHasTabAccess(user, 'portal') && (
          <StudentPortalView />
        )}
        {activeTab === 'dashboard' && userHasTabAccess(user, 'dashboard') && (
          <DashboardView />
        )}
        {activeTab === 'scanner' && userHasTabAccess(user, 'scanner') && (
          <LiveScannerView initialMode={scannerLaunch.mode} />
        )}
        {activeTab === 'manual' && userHasTabAccess(user, 'manual') && (
          <ManualAttendanceView />
        )}
        {activeTab === 'dailyCheck' && userHasTabAccess(user, 'dailyCheck') && (
          <DailyCheckView />
        )}
        {activeTab === 'leave' && userHasTabAccess(user, 'leave') && (
          <LeaveApplicationView />
        )}
        {activeTab === 'fine' && userHasTabAccess(user, 'fine') && (
          <FineTakaView />
        )}
        {activeTab === 'students' && userHasTabAccess(user, 'students') && (
          <StudentsView />
        )}
        {activeTab === 'reports' && userHasTabAccess(user, 'reports') && (
          <ReportsView />
        )}
        {activeTab === 'finalReport' && userHasTabAccess(user, 'finalReport') && (
          <FinalReportView />
        )}
        {activeTab === 'settings' && userHasTabAccess(user, 'settings') && (
          <SettingsView />
        )}
      </Suspense>
    </AppShell>
  );
}

export default function App() {
  return (
    <AppProvider>
      <MainRouter />
    </AppProvider>
  );
}
