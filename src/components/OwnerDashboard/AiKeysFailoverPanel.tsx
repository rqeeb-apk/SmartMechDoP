import React, { useState, useEffect, useCallback } from 'react';
import {
  Key,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  Zap,
  Check,
  Trash2,
  Eye,
  EyeOff,
  Loader2,
  ArrowLeftRight,
  Activity,
} from 'lucide-react';

interface AiKeyErrorInfo {
  message: string;
  at: string;
}

interface AiKeysStatus {
  primaryConfigured: boolean;
  primaryMasked: string | null;
  backupConfigured: boolean;
  backupMasked: string | null;
  backupSource: 'dashboard' | 'env' | 'none';
  mode: 'auto_failover' | 'force_backup';
  currentlyServingWith: 'primary' | 'backup' | 'none';
  failoverCount: number;
  lastFailoverAt: string | null;
  lastPrimaryError: AiKeyErrorInfo | null;
  lastBackupError: AiKeyErrorInfo | null;
  backupAddedAt: string | null;
  backupVerifiedAt: string | null;
}

interface TestSingleResult {
  configured: boolean;
  ok: boolean;
  latencyMs: number;
  message: string;
}

interface AiKeysFailoverPanelProps {
  ownerToken?: string | null;
}

export const AiKeysFailoverPanel: React.FC<AiKeysFailoverPanelProps> = ({ ownerToken }) => {
  const [status, setStatus] = useState<AiKeysStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState<boolean>(false);
  const [backupKeyInput, setBackupKeyInput] = useState<string>('');
  const [showKeyInput, setShowKeyInput] = useState<boolean>(false);
  const [verifyBeforeSave, setVerifyBeforeSave] = useState<boolean>(true);
  const [savingKey, setSavingKey] = useState<boolean>(false);
  const [switchingMode, setSwitchingMode] = useState<boolean>(false);
  const [testingKeys, setTestingKeys] = useState<boolean>(false);
  const [removingKey, setRemovingKey] = useState<boolean>(false);
  const [testResults, setTestResults] = useState<{
    primary: TestSingleResult;
    backup: TestSingleResult;
  } | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const authHeaders = useCallback((): Record<string, string> => {
    return ownerToken
      ? { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` }
      : { 'Content-Type': 'application/json' };
  }, [ownerToken]);

  const fetchStatus = useCallback(async () => {
    if (!ownerToken) return;
    setLoadingStatus(true);
    try {
      const res = await fetch('/api/owner/ai-keys/status', {
        headers: { Authorization: `Bearer ${ownerToken}` },
      });
      const data = await res.json();
      if (res.ok && data.success && data.status) {
        setStatus(data.status);
      }
    } catch (err) {
      console.error('[AI Keys Status Error]:', err);
    } finally {
      setLoadingStatus(false);
    }
  }, [ownerToken]);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const handleSaveBackupKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ownerToken) {
      setFeedback({ type: 'error', text: 'جلسة المالك غير مصادقة. يرجى تسجيل الدخول مجدداً.' });
      return;
    }
    const trimmed = backupKeyInput.trim();
    if (trimmed.length < 20) {
      setFeedback({ type: 'error', text: 'يرجى لصق مفتاح Gemini API صالح وكامل (20 حرفاً على الأقل).' });
      return;
    }

    setSavingKey(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/owner/ai-keys/backup', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ apiKey: trimmed, skipVerify: !verifyBeforeSave }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'تعذر حفظ المفتاح الإضافي.');
      }
      setBackupKeyInput('');
      setShowKeyInput(false);
      if (data.status) setStatus(data.status);
      setTestResults(null);
      setFeedback({ type: 'success', text: data.message });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'حدث خطأ أثناء تفعيل المفتاح الإضافي.' });
    } finally {
      setSavingKey(false);
    }
  };

  const handleChangeMode = async (mode: 'auto_failover' | 'force_backup') => {
    if (!ownerToken) return;
    setSwitchingMode(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/owner/ai-keys/mode', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ mode }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'تعذر تغيير وضع التشغيل.');
      }
      if (data.status) setStatus(data.status);
      setFeedback({ type: 'success', text: data.message });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'تعذر تغيير وضع تشغيل المفاتيح.' });
    } finally {
      setSwitchingMode(false);
    }
  };

  const handleTestKeys = async () => {
    if (!ownerToken) return;
    setTestingKeys(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/owner/ai-keys/test', {
        method: 'POST',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'تعذر اختبار المفاتيح.');
      }
      if (data.results) setTestResults(data.results);
      if (data.status) setStatus(data.status);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'تعذر فحص المفاتيح حالياً.' });
    } finally {
      setTestingKeys(false);
    }
  };

  const handleDeleteBackupKey = async () => {
    if (!ownerToken) return;
    setRemovingKey(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/owner/ai-keys/backup', {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'تعذر حذف المفتاح الإضافي.');
      }
      if (data.status) setStatus(data.status);
      setTestResults(null);
      setFeedback({ type: 'success', text: data.message });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'حدث خطأ أثناء حذف المفتاح.' });
    } finally {
      setRemovingKey(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Live Actions */}
      <div className="champagne-card dark:border-amber-500/30 p-5 sm:p-6 rounded-2xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-[#0F172A] dark:text-white flex items-center gap-2">
              <Key className="w-5 h-5 text-[#0EA5E9] dark:text-amber-400" />
              <span>إدارة مفاتيح الذكاء الاصطناعي والتبديل التلقائي (Failover)</span>
            </h3>
            <p className="text-xs text-[#475569] dark:text-slate-400 mt-1">
              أضف مفتاح ذكاء اصطناعي إضافياً هنا ليعمل الموقع تلقائياً في حال تعطل المفتاح الأساسي أو استهلاك حصته دون انقطاع لخدمات الطلاب.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleTestKeys}
              disabled={testingKeys || !ownerToken}
              className="px-3.5 py-2 rounded-xl bg-[#0EA5E9] hover:bg-[#0284C7] disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors"
            >
              {testingKeys ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Activity className="w-3.5 h-3.5" />}
              <span>{testingKeys ? 'جاري الفحص...' : 'فحص المفاتيح الآن'}</span>
            </button>

            <button
              type="button"
              onClick={fetchStatus}
              disabled={loadingStatus}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-bold text-[#0F172A] dark:text-slate-200 flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingStatus ? 'animate-spin' : ''}`} />
              <span>تحديث</span>
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs font-bold flex items-center gap-2 ${
              feedback.type === 'success'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/40 dark:text-emerald-200'
                : 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-200'
            }`}
          >
            {feedback.type === 'success' ? (
              <Check className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Primary & Backup Status Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Primary Key Card */}
          <div className="p-4 rounded-xl champagne-subcard border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#0F172A] dark:text-white">
                المفتاح الأساسي (الخادم)
              </span>
              {status?.currentlyServingWith === 'primary' ? (
                <span className="px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                  يخدم المنصة حالياً
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-[10px] font-bold">
                  {status?.primaryConfigured ? 'مهيأ' : 'غير مهيأ'}
                </span>
              )}
            </div>

            <div className="text-xs font-mono text-[#0284C7] dark:text-sky-300 bg-white/80 dark:bg-slate-950/60 px-3 py-2 rounded-lg border border-slate-200/80 dark:border-slate-800">
              {status?.primaryConfigured ? status.primaryMasked : 'غير مضبوط في متغيرات البيئة'}
            </div>

            {testResults?.primary && (
              <div
                className={`text-[11px] font-bold ${
                  testResults.primary.ok
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                نتيجة الفحص: {testResults.primary.message}{' '}
                {testResults.primary.latencyMs > 0 ? `(${testResults.primary.latencyMs}ms)` : ''}
              </div>
            )}

            {status?.lastPrimaryError && (
              <div className="text-[11px] text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-500/30 rounded-lg p-2">
                آخر خطأ مسجل ({new Date(status.lastPrimaryError.at).toLocaleTimeString('ar-EG')}):{' '}
                {status.lastPrimaryError.message}
              </div>
            )}
          </div>

          {/* Backup Key Card */}
          <div className="p-4 rounded-xl champagne-subcard border border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#0F172A] dark:text-white">
                المفتاح الإضافي (الاحتياطي)
              </span>
              {status?.currentlyServingWith === 'backup' ? (
                <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                  يعمل الآن بدلاً عن الأساسي
                </span>
              ) : (
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                    status?.backupConfigured
                      ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {status?.backupConfigured
                    ? status.backupSource === 'dashboard'
                      ? 'جاهز (مضاف من اللوحة)'
                      : 'جاهز (من البيئة)'
                    : 'غير مضاف بعد'}
                </span>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 text-xs font-mono text-[#0284C7] dark:text-amber-300 bg-white/80 dark:bg-slate-950/60 px-3 py-2 rounded-lg border border-slate-200/80 dark:border-slate-800">
              <span>
                {status?.backupConfigured ? status.backupMasked : 'لا يوجد مفتاح احتياطي مفعّل'}
              </span>
              {status?.backupSource === 'dashboard' && (
                <button
                  type="button"
                  onClick={handleDeleteBackupKey}
                  disabled={removingKey}
                  className="text-rose-600 dark:text-rose-400 hover:opacity-80 flex items-center gap-1 font-sans text-[11px] font-bold"
                  title="إزالة المفتاح الإضافي"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>إزالة</span>
                </button>
              )}
            </div>

            {testResults?.backup && testResults.backup.configured && (
              <div
                className={`text-[11px] font-bold ${
                  testResults.backup.ok
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                نتيجة الفحص: {testResults.backup.message}{' '}
                {testResults.backup.latencyMs > 0 ? `(${testResults.backup.latencyMs}ms)` : ''}
              </div>
            )}

            {status?.lastBackupError && (
              <div className="text-[11px] text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-500/30 rounded-lg p-2">
                آخر خطأ ({new Date(status.lastBackupError.at).toLocaleTimeString('ar-EG')}):{' '}
                {status.lastBackupError.message}
              </div>
            )}
          </div>
        </div>

        {/* Operating Mode & Failover Counter */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <ArrowLeftRight className="w-5 h-5 text-[#0EA5E9] dark:text-amber-400 shrink-0" />
            <div className="text-xs space-y-0.5">
              <div className="font-extrabold text-[#0F172A] dark:text-white">
                وضع تشغيل المفاتيح في جميع خدمات الموقع
              </div>
              <div className="text-[#475569] dark:text-slate-400 font-mono tabular-nums">
                مرات التبديل التلقائي المسجلة: {status?.failoverCount ?? 0}
                {status?.lastFailoverAt
                  ? ` • آخر تبديل: ${new Date(status.lastFailoverAt).toLocaleTimeString('ar-EG')}`
                  : ''}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={switchingMode}
              onClick={() => handleChangeMode('auto_failover')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
                status?.mode !== 'force_backup'
                  ? 'bg-[#0EA5E9] text-white border-[#0EA5E9] dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500'
                  : 'bg-white dark:bg-slate-800 text-[#475569] dark:text-slate-300 border-slate-300 dark:border-slate-700'
              }`}
            >
              تبديل تلقائي عند الخطأ (موصى به)
            </button>
            <button
              type="button"
              disabled={switchingMode || !status?.backupConfigured}
              onClick={() => handleChangeMode('force_backup')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all disabled:opacity-50 ${
                status?.mode === 'force_backup'
                  ? 'bg-[#0EA5E9] text-white border-[#0EA5E9] dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500'
                  : 'bg-white dark:bg-slate-800 text-[#475569] dark:text-slate-300 border-slate-300 dark:border-slate-700'
              }`}
            >
              تشغيل الموقع بالإضافي مباشرة
            </button>
          </div>
        </div>

        {/* Add / Update Backup Key Form */}
        <form
          onSubmit={handleSaveBackupKey}
          className="rounded-xl border border-sky-200 dark:border-amber-500/30 bg-sky-50/50 dark:bg-slate-900/70 p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <label className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0EA5E9] dark:text-amber-400" />
              <span>
                {status?.backupConfigured
                  ? 'تحديث مفتاح الذكاء الاصطناعي الإضافي'
                  : 'إضافة مفتاح ذكاء اصطناعي إضافي جديد'}
              </span>
            </label>
            <span className="text-[11px] text-[#475569] dark:text-slate-400">
              يُحفظ في ذاكرة الخادم المحمية ولا يُعرض نصه مجدداً
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <input
                type={showKeyInput ? 'text' : 'password'}
                value={backupKeyInput}
                onChange={(e) => setBackupKeyInput(e.target.value)}
                placeholder="الصق مفتاح Gemini API الإضافي هنا (AIzaSy...)"
                dir="ltr"
                autoComplete="off"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-10 pr-3.5 py-2.5 text-xs font-mono text-[#0F172A] dark:text-white focus:outline-none focus:border-[#0EA5E9]"
              />
              <button
                type="button"
                onClick={() => setShowKeyInput((v) => !v)}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
                title={showKeyInput ? 'إخفاء' : 'إظهار'}
              >
                {showKeyInput ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <button
              type="submit"
              disabled={savingKey || !backupKeyInput.trim()}
              className="px-5 py-2.5 rounded-xl bg-[#0EA5E9] hover:bg-[#0284C7] disabled:opacity-60 text-white dark:bg-gradient-to-r dark:from-amber-500 dark:to-amber-600 dark:text-slate-950 text-xs font-extrabold flex items-center justify-center gap-2 shrink-0 shadow-sm transition-all"
            >
              {savingKey ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              <span>{savingKey ? 'جاري التحقق والحفظ...' : 'حفظ وتفعيل المفتاح'}</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 flex-wrap text-[11px] text-[#475569] dark:text-slate-400">
            <label className="flex items-center gap-2 cursor-pointer font-medium">
              <input
                type="checkbox"
                checked={verifyBeforeSave}
                onChange={(e) => setVerifyBeforeSave(e.target.checked)}
                className="rounded accent-[#0EA5E9]"
              />
              <span>اختبار صلاحية المفتاح أمام Google Gemini تلقائياً قبل التفعيل</span>
            </label>
            <span>يعمل المفتاح تلقائياً في الشرح، التلخيص، الدكتور الذكي، تحليل PDF، والصوت.</span>
          </div>
        </form>
      </div>

      {/* Engine Reliability Overview Card */}
      <div className="champagne-card dark:border-amber-500/30 p-5 sm:p-6 rounded-2xl space-y-3">
        <h4 className="text-sm font-bold text-[#0F172A] dark:text-white flex items-center gap-2">
          <Zap className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          <span>حماية الطلبات وإدارة أخطاء 429 والضغط العالي</span>
        </h4>
        <div className="p-4 rounded-xl champagne-subcard space-y-2 font-mono text-xs text-[#334155] dark:text-slate-300">
          <div className="flex items-center justify-between text-[#0EA5E9] dark:text-cyan-400 border-b border-[rgba(212,175,55,0.25)] dark:border-slate-800 pb-2 font-bold">
            <span>المحرك الأساسي: gemini-4-hydrogen + احتياطي فوري</span>
            <span className="text-emerald-600 dark:text-emerald-400">الحالة: نشط ومحمي عبر الخادم</span>
          </div>
          <div>• تبديل تلقائي فوري للمفتاح الإضافي عند أخطاء الحصة (429) أو انتهاء صلاحية المفتاح</div>
          <div>• نظام التراجع الأسّي (Exponential Backoff + Jitter) وتدرج النماذج الذكية</div>
          <div>• عزل مفاتيح AI بالكامل على الخادم وعدم كشفها للمتصفح أو للطلاب</div>
        </div>
      </div>
    </div>
  );
};
