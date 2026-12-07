import React, { useState, useEffect } from 'react';
import { ShieldCheck, Moon, Sun, ExternalLink, LogOut, GraduationCap } from 'lucide-react';
import { OFFICIAL_LOGO_URL } from '../../services/storage';
import { getMainPlatformUrl } from '../../services/domainRouting';
import { OwnerLoginModal } from './OwnerLoginModal';
import { OwnerDashboardPage } from './OwnerDashboardPage';
import { DoctorDashboardPage } from '../DoctorQA/DoctorDashboardPage';

interface AdminPortalAppProps {
  isDark: boolean;
  setIsDark: (dark: boolean) => void;
}

export const AdminPortalApp: React.FC<AdminPortalAppProps> = ({ isDark, setIsDark }) => {
  // Keep server-issued owner Bearer token strictly in React memory (never localStorage)
  const [ownerToken, setOwnerToken] = useState<string | null>(null);
  const [portalMode, setPortalMode] = useState<'owner' | 'doctor'>('owner');

  useEffect(() => {
    document.title = 'لوحة التحكم والمالك | دكتور الميكاترونكس الذكي';
    const robotsMeta = document.querySelector('meta[name="robots"]');
    if (robotsMeta) {
      robotsMeta.setAttribute('content', 'noindex, nofollow');
    } else {
      const meta = document.createElement('meta');
      meta.name = 'robots';
      meta.content = 'noindex, nofollow';
      document.head.appendChild(meta);
    }
  }, []);

  const handleLogout = async () => {
    if (ownerToken) {
      try {
        await fetch('/api/owner/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${ownerToken}` },
        });
      } catch {
        // Ignore network errors during logout
      }
    }
    setOwnerToken(null);
    setPortalMode('owner');
  };

  const mainSiteUrl = getMainPlatformUrl();

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#061121] text-[#0F172A] dark:text-slate-100 flex flex-col font-sans transition-colors duration-200">
      {/* Admin Portal Dedicated Top Bar */}
      <header className="sticky top-0 z-50 w-full bg-white/95 dark:bg-[#071326]/95 backdrop-blur-md border-b border-[rgba(212,175,55,0.35)] dark:border-amber-500/30 shadow-sm">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl p-0.5 bg-gradient-to-tr from-[#D4AF37] via-[#0EA5E9] to-amber-500 shadow-md shrink-0">
              <img src={OFFICIAL_LOGO_URL} alt="Logo" className="w-full h-full object-cover rounded-lg" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#0EA5E9] dark:text-amber-400" />
                <h1 className="text-sm sm:text-base font-black text-[#0F172A] dark:text-white">
                  بوابة الإدارة والتحكم المركزية
                </h1>
              </div>
              <span className="text-[10px] font-mono text-[#0284C7] dark:text-amber-300/90 font-bold block">
                ADMIN3253.DR-MECHASMART.ONLINE
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Switch between Owner Console and Doctor Console */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold">
              <button
                type="button"
                onClick={() => setPortalMode('owner')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  portalMode === 'owner'
                    ? 'bg-[#0EA5E9] text-white dark:bg-amber-400 dark:text-slate-950 shadow-sm'
                    : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>لوحة المالك</span>
              </button>
              <button
                type="button"
                onClick={() => setPortalMode('doctor')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  portalMode === 'doctor'
                    ? 'bg-[#0EA5E9] text-white dark:bg-amber-400 dark:text-slate-950 shadow-sm'
                    : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                <GraduationCap className="w-3.5 h-3.5" />
                <span>لوحة الدكتور</span>
              </button>
            </div>

            <a
              href={mainSiteUrl}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#0284C7] dark:text-cyan-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <span>الموقع الرئيسي</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>

            <button
              type="button"
              onClick={() => setIsDark(!isDark)}
              aria-label={isDark ? 'الوضع النهاري' : 'الوضع الليلي'}
              className="p-2 rounded-xl bg-[#E0F2FE] dark:bg-slate-900 border border-[#0EA5E9]/30 dark:border-slate-700 text-[#0284C7] dark:text-amber-400 cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {ownerToken && (
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/20 dark:hover:bg-rose-500/30 border border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs font-bold cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>خروج</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Admin Portal Body */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-6 flex flex-col">
        {portalMode === 'doctor' ? (
          <DoctorDashboardPage
            preAuthenticated={Boolean(ownerToken)}
            onExit={() => setPortalMode('owner')}
          />
        ) : !ownerToken ? (
          <div className="flex-1 flex items-center justify-center">
            <OwnerLoginModal
              isOpen={true}
              standalone={true}
              onSuccess={(token) => setOwnerToken(token)}
            />
          </div>
        ) : (
          <OwnerDashboardPage ownerToken={ownerToken} onLogout={handleLogout} />
        )}
      </main>

      <footer className="py-4 px-4 text-center text-[11px] text-[#64748B] dark:text-slate-500 border-t border-slate-200/70 dark:border-slate-800/70">
        لوحة التحكم الإدارية المستقلة · منصة دكتور الميكاترونكس الذكي (admin3253.dr-mechasmart.online)
      </footer>
    </div>
  );
};
