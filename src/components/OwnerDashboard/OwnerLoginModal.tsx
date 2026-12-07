import React, { useState, useEffect } from 'react';
import { ShieldCheck, Lock, Mail, KeyRound, AlertTriangle, CheckCircle2, X, RefreshCw, Cpu, Sparkles } from 'lucide-react';
import { OFFICIAL_LOGO_URL } from '../../services/storage';

interface OwnerLoginModalProps {
  isOpen: boolean;
  onClose?: () => void;
  onSuccess: (token: string) => void;
  standalone?: boolean;
}

export const OwnerLoginModal: React.FC<OwnerLoginModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  standalone = false,
}) => {
  const [stage, setStage] = useState<1 | 2 | 3>(1);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');

  const [checkingConfig, setCheckingConfig] = useState(true);
  const [isConfigured, setIsConfigured] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remainingAttempts, setRemainingAttempts] = useState<number | null>(null);
  const [lockedSec, setLockedSec] = useState<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setCheckingConfig(true);
    fetch('/api/owner/bootstrap-status')
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && typeof data?.configured === 'boolean') {
          setIsConfigured(data.configured);
        }
      })
      .catch(() => {
        if (!cancelled) setIsConfigured(true);
      })
      .finally(() => {
        if (!cancelled) setCheckingConfig(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;
    if (lockedSec && lockedSec > 0) {
      interval = setInterval(() => {
        setLockedSec((prev) => (prev && prev > 1 ? prev - 1 : null));
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [lockedSec]);

  if (!isOpen) return null;

  const handleBootstrapSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.includes('@')) {
      setError('يرجى إدخال بريد إلكتروني صحيح لمالك المنصة');
      return;
    }
    if (password.trim().length < 6) {
      setError('كلمة المرور يجب ألا تقل عن 6 أحرف');
      return;
    }
    if (pin.trim().length < 4) {
      setError('رمز PIN يجب ألا يقل عن 4 أرقام');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/owner/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password: password.trim(), pin: pin.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'تعذر إعداد حساب المالك');
      }
      onSuccess(data.token);
      if (onClose) onClose();
    } catch (err: any) {
      setError(err.message || 'حدث خطأ أثناء إعداد الحساب');
    } finally {
      setLoading(false);
    }
  };

  const handleNextStage = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (stage === 1) {
      if (!email.includes('@')) {
        setError('يرجى إدخال بريد إلكتروني صحيح لمالك المنصة');
        return;
      }
      setStage(2);
    } else if (stage === 2) {
      if (!password || password.length < 6) {
        setError('كلمة المرور يجب ألا تقل عن 6 أحرف');
        return;
      }
      setStage(3);
    } else if (stage === 3) {
      handleSubmitFinal();
    }
  };

  const handleSubmitFinal = async () => {
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/owner/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, pin }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        if (data.needsBootstrap) {
          setIsConfigured(false);
          setStage(1);
        }
        if (data.locked) {
          setLockedSec(data.remainingSec || 900);
        }
        if (data.remainingAttempts !== undefined) {
          setRemainingAttempts(data.remainingAttempts);
        }
        throw new Error(data.error || 'فشلت عملية المصادقة');
      }

      onSuccess(data.token);
      if (onClose) onClose();
    } catch (err: any) {
      setError(err.message || 'حدث خطأ في خادم المصادقة');
    } finally {
      setLoading(false);
    }
  };

  const cardContent = (
    <div
      className="relative w-full max-w-lg champagne-card dark:bg-[#0F213E] rounded-3xl p-5 sm:p-8 shadow-2xl text-[#0F172A] dark:text-slate-100 text-right overflow-hidden my-auto"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Glow Effects */}
      <div className="hidden dark:block absolute -top-24 -left-24 w-48 h-48 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="hidden dark:block absolute -bottom-24 -right-24 w-48 h-48 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

      {/* Close Button (hidden in standalone admin portal) */}
      {!standalone && onClose && (
        <button
          onClick={onClose}
          className="absolute top-4 left-4 p-2 text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white bg-white dark:bg-slate-800/60 border border-[rgba(212,175,55,0.3)] dark:border-transparent rounded-full transition-colors z-10"
        >
          <X className="w-5 h-5" />
        </button>
      )}

      {/* Header Badge */}
      <div className="flex items-center gap-3 mb-6 border-b border-[rgba(212,175,55,0.25)] dark:border-amber-500/20 pb-4">
        <div className="w-12 h-12 rounded-2xl p-0.5 bg-gradient-to-tr from-[#0EA5E9] via-amber-400 to-[#0284C7] shadow-md shrink-0">
          <img src={OFFICIAL_LOGO_URL} alt="Logo" className="w-full h-full object-cover rounded-xl" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#0EA5E9] dark:text-amber-400" />
            <h3 className="text-lg font-bold text-[#0F172A] dark:text-white">
              {isConfigured ? 'مصادقة مالك المنصة' : 'الإعداد الأولي لحساب المالك'}
            </h3>
          </div>
          <p className="text-xs text-[#475569] dark:text-amber-300/80 font-mono">
            admin3253.dr-mechasmart.online · بوابة الإدارة المركزية
          </p>
        </div>
      </div>

      {checkingConfig ? (
        <div className="py-10 text-center space-y-3">
          <RefreshCw className="w-7 h-7 animate-spin text-[#0EA5E9] dark:text-amber-400 mx-auto" />
          <p className="text-xs font-bold text-[#475569] dark:text-slate-300">جاري التحقق من حالة الخادم...</p>
        </div>
      ) : !isConfigured ? (
        /* First-run Claim / Setup Form when env credentials are not yet configured */
        <form onSubmit={handleBootstrapSubmit} className="space-y-4">
          <div className="p-3.5 rounded-2xl bg-[#E0F2FE]/70 dark:bg-amber-500/10 border border-[#0EA5E9]/30 dark:border-amber-500/30 text-xs text-[#0F172A] dark:text-amber-200 leading-relaxed flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 text-[#0EA5E9] dark:text-amber-400 shrink-0 mt-0.5" />
            <span>
              مرحباً بك في بوابة الإدارة المستقلة. لم يتم تعيين بيانات اعتماد المالك في الخادم بعد؛ قم بإنشاء بريد وكلمة مرور ورمز PIN الخاص بك الآن لتأمين اللوحة.
            </span>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-[#0F172A] dark:text-slate-300 block mb-1">
              البريد الإلكتروني للمالك:
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@dr-mechasmart.online"
              required
              className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900/90 border border-[rgba(212,175,55,0.35)] dark:border-slate-700 text-[#0F172A] dark:text-white font-mono text-sm"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-[#0F172A] dark:text-slate-300 block mb-1">
              كلمة المرور (6 أحرف على الأقل):
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="أدخل كلمة مرور قوية"
              required
              className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900/90 border border-[rgba(212,175,55,0.35)] dark:border-slate-700 text-[#0F172A] dark:text-white font-mono text-sm"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-[#0F172A] dark:text-slate-300 block mb-1">
              الرمز السري PIN (4 إلى 6 أرقام):
            </label>
            <input
              type="password"
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="••••"
              required
              className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900/90 border border-[rgba(212,175,55,0.45)] dark:border-amber-500/50 text-[#0F172A] dark:text-amber-400 text-center font-mono text-xl tracking-[0.4em]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#0EA5E9] hover:bg-[#0284C7] dark:bg-gradient-to-r dark:from-amber-500 dark:to-amber-600 text-white dark:text-slate-950 font-black text-xs shadow-md transition-all disabled:opacity-50"
          >
            <Cpu className="w-4 h-4" />
            <span>{loading ? 'جاري التهيئة والتشفير...' : 'حفظ الاعتماد والدخول للوحة المالك'}</span>
          </button>
        </form>
      ) : (
        <>
          {/* Progress Tracker Steps */}
          <div className="flex items-center justify-between mb-6 px-2">
            {[
              { step: 1, label: 'البريد', icon: Mail },
              { step: 2, label: 'كلمة المرور', icon: Lock },
              { step: 3, label: 'الرمز السري PIN', icon: KeyRound },
            ].map((s) => {
              const isDone = stage > s.step;
              const isCurrent = stage === s.step;
              return (
                <div key={s.step} className="flex items-center gap-2">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                      isDone
                        ? 'bg-emerald-500 text-white dark:text-slate-950 font-mono'
                        : isCurrent
                        ? 'bg-[#0EA5E9] text-white dark:bg-amber-400 dark:text-slate-950 ring-4 ring-[#0EA5E9]/20 dark:ring-amber-500/20'
                        : 'bg-slate-200 dark:bg-slate-800 text-[#475569] dark:text-slate-400'
                    }`}
                  >
                    {isDone ? <CheckCircle2 className="w-4 h-4" /> : s.step}
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      isCurrent ? 'text-[#0284C7] dark:text-amber-300' : 'text-[#475569] dark:text-slate-400'
                    }`}
                  >
                    {s.label}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Error / Lockout Banners */}
          {lockedSec ? (
            <div className="mb-6 p-4 rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-500 dark:text-rose-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block mb-1">تم حظر الوصول المؤقت (Brute-Force Protection)</span>
                <span>
                  تجاوزت الحد المسموح به من المحاولات الفاشلة. المتبقي حتى رفع الحظر:{' '}
                  <strong className="font-mono text-[#0F172A] dark:text-white">
                    {Math.floor(lockedSec / 60)} دقيقة و {lockedSec % 60} ثانية
                  </strong>
                </span>
              </div>
            </div>
          ) : null}

          {error && !lockedSec ? (
            <div className="mb-6 p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-500 dark:text-rose-400 shrink-0" />
                <span>{error}</span>
              </div>
              {remainingAttempts !== null && (
                <span className="px-2 py-0.5 rounded bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-200 font-mono text-[10px]">
                  محاولات: {remainingAttempts}/5
                </span>
              )}
            </div>
          ) : null}

          {/* Form Stages */}
          <form onSubmit={handleNextStage} className="space-y-4">
            {stage === 1 && (
              <div className="space-y-2">
                <label className="text-xs font-bold text-[#0F172A] dark:text-slate-300 flex items-center gap-2">
                  <Mail className="w-4 h-4 text-[#0EA5E9] dark:text-amber-400" />
                  <span>المرحلة 1: البريد الإلكتروني للمالك</span>
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="أدخل البريد الإلكتروني للمالك"
                  disabled={!!lockedSec}
                  required
                  className="w-full px-4 py-3 rounded-xl bg-white dark:bg-slate-900/90 border border-[rgba(212,175,55,0.35)] dark:border-slate-700 text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] focus:outline-none focus:border-[#0EA5E9] dark:focus:border-amber-400 font-mono text-sm"
                />
              </div>
            )}

            {stage === 2 && (
              <div className="space-y-2">
                <label className="text-xs font-bold text-[#0F172A] dark:text-slate-300 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#0EA5E9] dark:text-amber-400" />
                  <span>المرحلة 2: كلمة المرور</span>
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="أدخل كلمة المرور"
                  disabled={!!lockedSec}
                  required
                  className="w-full px-4 py-3 rounded-xl bg-white dark:bg-slate-900/90 border border-[rgba(212,175,55,0.35)] dark:border-slate-700 text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] focus:outline-none focus:border-[#0EA5E9] dark:focus:border-amber-400 font-mono text-sm"
                />
              </div>
            )}

            {stage === 3 && (
              <div className="space-y-2">
                <label className="text-xs font-bold text-[#0F172A] dark:text-slate-300 flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#0EA5E9] dark:text-amber-400" />
                  <span>المرحلة 3: الرمز السري PIN</span>
                </label>
                <input
                  type="password"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="••••"
                  disabled={!!lockedSec}
                  required
                  className="w-full px-4 py-3 rounded-xl bg-white dark:bg-slate-900/90 border border-[rgba(212,175,55,0.45)] dark:border-amber-500/50 text-[#0F172A] dark:text-amber-400 text-center font-mono text-2xl tracking-[0.5em] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#0EA5E9] dark:focus:border-amber-400"
                />
              </div>
            )}

            <div className="flex items-center justify-between pt-4">
              {stage > 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setStage((s) => (s - 1) as any);
                  }}
                  disabled={loading || !!lockedSec}
                  className="px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#475569] dark:text-slate-300 hover:bg-[#F8FAFC] dark:hover:bg-slate-700 text-xs font-bold transition-colors"
                >
                  السابق
                </button>
              ) : (
                <div />
              )}

              <button
                type="submit"
                disabled={loading || !!lockedSec}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#0EA5E9] hover:bg-[#0284C7] dark:bg-gradient-to-r dark:from-amber-500 dark:to-amber-600 text-white dark:text-slate-950 font-bold text-xs shadow-md transition-all disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>جاري التحقق عبر الخادم...</span>
                  </>
                ) : stage < 3 ? (
                  <span>الانتقال للمرحلة {stage + 1}</span>
                ) : (
                  <>
                    <Cpu className="w-4 h-4" />
                    <span>تأكيد ودخول لوحة المالك</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </>
      )}

      <div className="mt-6 pt-4 border-t border-[rgba(212,175,55,0.22)] dark:border-slate-800/80 text-[10px] text-[#475569] dark:text-slate-400 text-center flex items-center justify-center gap-2 font-mono">
        <span>DR. SMART MECHATRONICS</span>
        <span>•</span>
        <span>PROTECTED OWNER CONSOLE</span>
      </div>
    </div>
  );

  if (standalone) {
    return <div className="w-full flex items-center justify-center p-3 sm:p-6">{cardContent}</div>;
  }

  return (
    <div className="fixed inset-0 z-[120] overflow-y-auto overflow-x-hidden bg-slate-900/65 dark:bg-black/85 backdrop-blur-md animate-fade-in">
      <div className="min-h-full w-full flex items-center justify-center p-3 sm:p-6 text-center">
        {cardContent}
      </div>
    </div>
  );
};
