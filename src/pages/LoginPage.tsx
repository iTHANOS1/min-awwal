import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Mail,
  ShieldCheck,
  Loader2,
  RefreshCw,
  ExternalLink,
  AlertCircle,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useApp } from '../context/AppContext';

const API_BASE =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_PAYMENT_API_URL ||
  'http://localhost:4001';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { loginUser, playTone, showToast } = useApp();

  const [mode, setMode] = useState<'email' | 'email-otp'>('email');
  const [email, setEmail] = useState('');
  const [normalizedEmail, setNormalizedEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [playerName, setPlayerName] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  const [authStatus, setAuthStatus] = useState<{
    checked: boolean;
    serverOnline: boolean;
    emailConfigured: boolean;
    emailProvider: string;
  }>({
    checked: false,
    serverOnline: false,
    emailConfigured: false,
    emailProvider: 'unconfigured',
  });

  const [devPreviewCode, setDevPreviewCode] = useState<string | null>(null);
  const [liveDelivered, setLiveDelivered] = useState(false);

  useEffect(() => {
    fetch(`${API_BASE}/api/auth/status`)
      .then((r) => r.json())
      .then((d) =>
        setAuthStatus({
          checked: true,
          serverOnline: true,
          emailConfigured: Boolean(d.emailConfigured),
          emailProvider: d.emailProvider || 'unconfigured',
        })
      )
      .catch(() =>
        setAuthStatus({
          checked: true,
          serverOnline: false,
          emailConfigured: false,
          emailProvider: 'offline',
        })
      );
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const requestEmailOtp = async () => {
    const clean = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) {
      setErrorMsg('أدخل بريداً إلكترونياً صحيحاً (مثال: name@gmail.com).');
      showToast('أدخل بريداً إلكترونياً صحيحاً.', 'warning');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    setDevPreviewCode(null);
    setLiveDelivered(false);

    try {
      const resp = await fetch(`${API_BASE}/api/auth/send-email-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: clean }),
      });
      const data = await resp.json();

      if (!resp.ok || !data.ok) {
        setErrorMsg(data.message || 'تعذر إرسال رمز التحقق للبريد الإلكتروني.');
        showToast(data.message || 'تعذر إرسال رمز التحقق.', 'warning');
        setLoading(false);
        return;
      }

      playTone('click');
      setNormalizedEmail(data.email || clean);
      setResendCooldown(25);
      setOtp('');
      setMode('email-otp');

      if (data.liveEmail) {
        setLiveDelivered(true);
        showToast(`تم إرسال رمز التحقق إلى بريدك الإلكتروني ${data.email}`, 'success');
      } else {
        setDevPreviewCode(data.devCode || null);
        showToast('تم توليد رمز تحقق من السيرفر (وضع التجربة).', 'info');
      }
    } catch {
      setErrorMsg('تعذر الاتصال بسيرفر التحقق المحلي (http://localhost:4001).');
      showToast('سيرفر التحقق غير متصل حالياً.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyEmailOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.trim().length < 6) {
      setErrorMsg('أدخل رمز التحقق المكوّن من ٦ أرقام.');
      return;
    }

    setLoading(true);
    setErrorMsg('');

    try {
      const resp = await fetch(`${API_BASE}/api/auth/verify-email-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: normalizedEmail || email.trim(),
          code: otp.trim(),
          name: playerName.trim(),
        }),
      });
      const data = await resp.json();

      if (!resp.ok || !data.ok) {
        playTone('wrong');
        setErrorMsg(data.message || 'رمز التحقق غير صحيح.');
        showToast(data.message || 'رمز التحقق غير صحيح.', 'error');
        setLoading(false);
        return;
      }

      playTone('correct');
      loginUser(data.user.email, data.user.name);
      navigate('/arena');
    } catch {
      setErrorMsg('تعذر التحقق من الرمز — تأكد من تشغيل سيرفر التحقق.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col justify-between overflow-hidden px-4 py-6">
      <div className="mx-auto flex w-full max-w-3xl items-center justify-between">
        <Link
          to="/"
          className="btn-ghost-arena inline-flex h-10 w-10 items-center justify-center rounded-xl"
          aria-label="رجوع"
        >
          <ArrowRight className="h-4 w-4" />
        </Link>

        <Link to="/arena" className="text-xs sm:text-sm font-black text-[#0D7C66] hover:underline">
          العودة لساحة الألعاب
        </Link>
      </div>

      <div className="relative z-10 mx-auto w-full max-w-md py-8">
        <div className="rounded-3xl border-2 border-[#151B26] bg-white p-6 sm:p-8 shadow-[8px_8px_0px_#0D7C66]">
          <div className="mb-5">
            <BrandLogo size="md" />
            <h1 className="mt-4 font-display text-3xl font-black text-[#151B26]">
              {mode === 'email-otp' ? 'تأكيد رمز التحقق' : 'الدخول بالبريد الإلكتروني'}
            </h1>
            <p className="mt-1.5 text-xs font-medium text-slate-600">
              نصلك برسالة تحتوي كود تحقق من ٦ أرقام لحفظ حسابك ورصيدك وجولاتك بأمان.
            </p>
          </div>

          {authStatus.checked && (
            <div
              className={`mb-5 flex items-center gap-2 rounded-xl border-[1.5px] border-[#151B26] px-3 py-2 text-[11px] font-bold ${
                authStatus.emailConfigured
                  ? 'bg-[#E6F7F2] text-[#0D7C66]'
                  : authStatus.serverOnline
                  ? 'bg-[#FEF3DC] text-[#92400E]'
                  : 'bg-[#FDECE8] text-[#B8331D]'
              }`}
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              {authStatus.emailConfigured ? (
                <span>التحقق عبر البريد الإلكتروني مفعّل — يصلك كود الدخول فوراً في صندوق الوارد.</span>
              ) : authStatus.serverOnline ? (
                <span>
                  سيرفر التحقق شغّال (وضع التجربة) — أضف بيانات{' '}
                  <a
                    href="https://myaccount.google.com/apppasswords"
                    target="_blank"
                    rel="noreferrer"
                    className="underline font-black inline-flex items-center gap-0.5"
                  >
                    حساب Google <ExternalLink className="h-2.5 w-2.5" />
                  </a>{' '}
                  في ملف <strong className="font-black">اعدادات_من_اول.txt</strong> على سطح المكتب.
                </span>
              ) : (
                <span>سيرفر التحقق غير مشغّل — شغّل <code className="font-mono">npm run payment-server</code>.</span>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border-[1.5px] border-[#D6452D] bg-[#FDECE8] px-3.5 py-2.5 text-xs font-bold text-[#B8331D]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {mode === 'email' ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                requestEmailOtp();
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-black text-[#151B26] mb-2">
                  البريد الإلكتروني
                </label>
                <div className="flex items-center overflow-hidden rounded-xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] focus-within:bg-white">
                  <span className="px-3 text-slate-500">
                    <Mail className="h-4 w-4" />
                  </span>
                  <input
                    type="email"
                    dir="ltr"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@gmail.com"
                    className="w-full bg-transparent px-2 py-3.5 text-sm font-black text-[#151B26] placeholder:text-slate-400 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn-mint w-full inline-flex items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-black disabled:opacity-60"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
                <span>{loading ? 'جاري إرسال رمز التحقق...' : 'إرسال رمز التحقق إلى البريد'}</span>
              </button>

              <div className="pt-2 flex flex-col items-center gap-2 text-xs">
                <Link to="/arena" className="font-bold text-slate-500 hover:text-[#151B26]">
                  تصفح واللعب كضيف بدون تسجيل
                </Link>
              </div>
            </form>
          ) : (
            <form onSubmit={handleVerifyEmailOtp} className="space-y-4 animate-pop-in">
              <div className="rounded-xl border-[1.5px] border-[#151B26] bg-[#E6F7F2] px-3.5 py-2.5 text-xs font-bold text-[#151B26]">
                {liveDelivered ? (
                  <span>
                    تم إرسال رسالة برمز التحقق إلى بريدك <strong dir="ltr">{normalizedEmail}</strong> (تحقّق من الوارد أو الرسائل غير المرغوب فيها).
                  </span>
                ) : (
                  <div className="space-y-1">
                    <div>
                      البريد المستهدف: <strong dir="ltr">{normalizedEmail}</strong>
                    </div>
                    {devPreviewCode && (
                      <div className="flex items-center justify-between rounded-lg border border-[#151B26] bg-white px-3 py-1.5 mt-1">
                        <span className="text-[11px] font-bold text-slate-600">
                          رمز التحقق المولّد من السيرفر (وضع التجربة):
                        </span>
                        <span dir="ltr" className="font-mono text-base font-black tracking-widest text-[#0D7C66]">
                          {devPreviewCode}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-black text-[#151B26] mb-1.5">
                  اسمك الظاهر في الألعاب (اختياري)
                </label>
                <input
                  type="text"
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  placeholder="مثال: فهد"
                  className="w-full rounded-xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] px-4 py-3 text-sm font-black text-[#151B26] placeholder:text-slate-400 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-[#151B26] mb-1.5">
                  أدخل رمز التحقق (٦ أرقام)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  required
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/[^\d]/g, ''))}
                  placeholder="000000"
                  className="w-full rounded-xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] px-4 py-3.5 text-center font-mono text-2xl font-black tracking-[0.35em] text-[#0D7C66] focus:bg-white focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn-mint w-full inline-flex items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-black disabled:opacity-60"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                <span>{loading ? 'جاري التحقق...' : 'تأكيد الرمز ودخول الحساب'}</span>
              </button>

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setMode('email');
                  }}
                  className="font-bold text-slate-600 hover:text-[#151B26]"
                >
                  تعديل البريد الإلكتروني
                </button>
                <button
                  type="button"
                  disabled={resendCooldown > 0 || loading}
                  onClick={requestEmailOtp}
                  className="inline-flex items-center gap-1 font-black text-[#0D7C66] disabled:text-slate-400"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {resendCooldown > 0 ? `إعادة الإرسال بعد ${resendCooldown}ث` : 'إعادة إرسال الرمز'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      <div className="text-center text-[11px] font-bold text-slate-600">
        بدخولك فإنك توافق على{' '}
        <Link to="/terms-and-conditions" className="text-[#151B26] underline hover:text-[#D6452D]">
          الشروط والأحكام
        </Link>{' '}
        و
        <Link to="/privacy-policy" className="text-[#151B26] underline hover:text-[#D6452D]">
          سياسة الخصوصية
        </Link>
        .
      </div>
    </div>
  );
};
