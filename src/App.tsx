import { Suspense, lazy } from 'react';
import { AppShell } from './components/AppShell';
import { LoginScreen } from './components/LoginScreen';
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

function ViewFallback() {
  const { t } = useApp();
  return (
    <div className="py-16 flex items-center justify-center text-xs font-medium text-slate-400">
      {t.common.loading}
    </div>
  );
}

function MainRouter() {
  const { user, activeTab } = useApp();

  if (!user) {
    return <LoginScreen />;
  }

  return (
    <AppShell>
      <Suspense fallback={<ViewFallback />}>
        {user.role === 'student' ? (
          activeTab === 'leave' ? (
            <LeaveApplicationView />
          ) : (
            <StudentPortalView />
          )
        ) : (
          <>
            {activeTab === 'dashboard' && <DashboardView />}
            {activeTab === 'scanner' && <LiveScannerView />}
            {activeTab === 'manual' && <ManualAttendanceView />}
            {activeTab === 'dailyCheck' && <DailyCheckView />}
            {activeTab === 'leave' && <LeaveApplicationView />}
            {activeTab === 'fine' && <FineTakaView />}
            {activeTab === 'students' && <StudentsView />}
            {activeTab === 'reports' && <ReportsView />}
            {activeTab === 'finalReport' && <FinalReportView />}
            {activeTab === 'settings' && user.role === 'admin' && <SettingsView />}
          </>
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
