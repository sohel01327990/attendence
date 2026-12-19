import { useState, type FormEvent } from 'react';
import {
  Globe,
  GraduationCap,
  IdCard,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { SCHOOL_CREST_URL } from '../constants/assets';
import { useApp } from '../contexts/AppContext';

function getOverlayClass(opacityValue?: number): string {
  const val = opacityValue ?? 45;
  if (val <= 5) return 'bg-slate-950/0';
  if (val <= 20) return 'bg-slate-950/15';
  if (val <= 35) return 'bg-slate-950/30';
  if (val <= 50) return 'bg-slate-950/45';
  if (val <= 65) return 'bg-slate-950/60';
  return 'bg-slate-950/75';
}

export function LoginScreen() {
  const {
    t,
    lang,
    toggleLang,
    settings,
    accounts,
    login,
    loginStudentById,
  } = useApp();

  const primaryAdminEmail =
    accounts.find((a) => a.role === 'admin')?.email ?? 'admin@school.edu.bd';

  const [loginMode, setLoginMode] = useState<'staff' | 'student'>('staff');
  const [email, setEmail] = useState(primaryAdminEmail);
  const [password, setPassword] = useState('password123');
  const [studentIdInput, setStudentIdInput] = useState('');
  const [error, setError] = useState('');

  const schoolDisplayName =
    lang === 'bn' ? settings.schoolNameBn : settings.schoolName;
  const appTitle =
    lang === 'bn'
      ? settings.appTitleBn || t.appName
      : settings.appTitleEn || t.appName;
  const logoSrc = settings.schoolLogoUrl || SCHOOL_CREST_URL;
  const hasBgPhoto = Boolean(settings.loginBackgroundUrl);

  const handleStaffSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const ok = login(email, password);
    if (!ok) {
      setError(t.invalidCredentials);
    }
  };

  const handleStudentSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const ok = loginStudentById(studentIdInput);
    if (!ok) {
      setError(
        lang === 'bn'
          ? 'এই শিক্ষার্থী আইডি নম্বরটি পাওয়া যায়নি। সঠিক আইডি নম্বর দিন।'
          : 'Student ID not found. Please enter a valid active Student ID.'
      );
    }
  };

  return (
    <div className="relative min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 sm:p-6 overflow-hidden">
      {/* Custom Login Background Image + Scrim Overlay */}
      {hasBgPhoto && (
        <>
          <img
            src={settings.loginBackgroundUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="fixed inset-0 w-full h-full object-cover pointer-events-none select-none"
          />
          <div
            aria-hidden="true"
            className={`fixed inset-0 pointer-events-none transition-colors ${getOverlayClass(
              settings.loginOverlayOpacity
            )}`}
          />
        </>
      )}

      {/* Main Centered Auth Card */}
      <div
        className={`relative z-10 w-full max-w-md mx-auto border rounded-xl p-6 sm:p-8 ${
          hasBgPhoto
            ? 'bg-white/95 backdrop-blur-md border-white/80 shadow-xl'
            : 'bg-white border-slate-200 shadow-xs'
        }`}
      >
        <button
          type="button"
          onClick={toggleLang}
          className="absolute top-4 right-4 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap cursor-pointer"
        >
          <Globe className="w-3.5 h-3.5 text-emerald-700" />
          <span>{t.common.languageSwitch}</span>
        </button>

        <div className="flex flex-col items-center text-center mb-5 pt-2">
          <img
            src={logoSrc}
            alt={schoolDisplayName}
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-xl object-cover border border-slate-200 mb-3 bg-white"
          />
          <h1 className="text-xl font-bold text-slate-900 tracking-tight text-balance">
            {appTitle}
          </h1>
        </div>

        {/* Mode Switch: Staff (Email & Password) vs Student (ID Only, No Password) */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200 mb-5">
          <button
            type="button"
            onClick={() => {
              setLoginMode('staff');
              setError('');
            }}
            className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              loginMode === 'staff'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            <span>{lang === 'bn' ? 'অ্যাডমিন / শিক্ষক' : 'Admin / Staff'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setLoginMode('student');
              setError('');
            }}
            className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              loginMode === 'student'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5 text-amber-700 shrink-0" />
            <span>{lang === 'bn' ? 'শিক্ষার্থী (আইডি)' : 'Student (ID)'}</span>
          </button>
        </div>

        {loginMode === 'staff' ? (
          <form onSubmit={handleStaffSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                {t.email}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 bg-white"
                  placeholder="admin@school.edu.bd"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                {t.password}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 bg-white"
                  placeholder="••••••••"
                />
              </div>
            </div>

            {error && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {t.signIn}
            </button>
          </form>
        ) : (
          <form onSubmit={handleStudentSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                {lang === 'bn'
                  ? 'শিক্ষার্থী আইডি নম্বর (পাসওয়ার্ড লাগে না)'
                  : 'Student ID Number (No Password Required)'}
              </label>
              <div className="relative">
                <IdCard className="w-4 h-4 text-amber-700 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  required
                  autoFocus
                  value={studentIdInput}
                  onChange={(e) => setStudentIdInput(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-lg font-mono-tabular uppercase focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 bg-white"
                  placeholder="STD-2026-001"
                />
              </div>
              <p className="text-[11px] text-slate-500 mt-1.5">
                {lang === 'bn'
                  ? 'আপনার আইডি কার্ডের নম্বরটি লিখে সরাসরি প্রবেশ করুন।'
                  : 'Enter the ID number printed on your Student ID card.'}
              </p>
            </div>

            {error && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {lang === 'bn' ? 'আইডি দিয়ে প্রবেশ করুন' : 'Sign In with Student ID'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
