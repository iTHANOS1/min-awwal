import React, { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Receipt,
  CheckCircle2,
  ShieldCheck,
  X,
  Layers,
  Lock,
  AlertTriangle,
  Building2,
  ExternalLink,
  Loader2,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { PassPackageCard } from '../components/PassPackageCard';
import { PASS_PACKAGES, type PassPackage } from '../data/siteContent';
import { useApp } from '../context/AppContext';

const PAYMENT_API = 'http://localhost:4001/api/payments';

interface GatewayStatus {
  online: boolean;
  configured: boolean;
  mode: 'live' | 'test' | 'unconfigured';
}

export const TopUpPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, addCredits, invoices, playTone, showToast } = useApp();
  const [selectedPkg, setSelectedPkg] = useState<PassPackage | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'mada' | 'apple' | 'stc'>('mada');
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [gatewayStatus, setGatewayStatus] = useState<GatewayStatus>({
    online: false,
    configured: false,
    mode: 'unconfigured',
  });

  useEffect(() => {
    fetch(`${PAYMENT_API}/status`)
      .then((r) => r.json())
      .then((d) => {
        setGatewayStatus({
          online: Boolean(d.ok),
          configured: Boolean(d.configured),
          mode: d.mode || 'unconfigured',
        });
      })
      .catch(() => {
        setGatewayStatus({ online: false, configured: false, mode: 'unconfigured' });
      });
  }, []);

  useEffect(() => {
    const pkgId = searchParams.get('packageId');
    if (pkgId) {
      const found = PASS_PACKAGES.find((p) => p.id === pkgId);
      if (found) setSelectedPkg(found);
    }

    const returnedPaymentId = searchParams.get('id');
    const verifyPkgId = searchParams.get('verifyPackage');
    if (returnedPaymentId && verifyPkgId) {
      fetch(
        `${PAYMENT_API}/verify/${encodeURIComponent(returnedPaymentId)}?packageId=${encodeURIComponent(verifyPkgId)}`
      )
        .then((r) => r.json())
        .then((res) => {
          if (res.verified) {
            playTone('win');
            addCredits(res.credits, res.tierName, res.priceSar, res.paymentId, 'مُيسّر / تاب');
          } else {
            showToast(res.message || 'لم يكتمل الدفع لدى البنك — لم يتم شحن الرصيد.', 'error');
          }
          setSearchParams({});
        })
        .catch(() => {
          showToast('تعذر التحقق من عملية الدفع مع السيرفر.', 'error');
        });
    }
  }, [searchParams, setSearchParams, addCredits, playTone, showToast]);

  const handleProceedToRealPayment = async () => {
    if (!selectedPkg) return;
    setSubmitting(true);
    setCheckoutError(null);
    playTone('click');

    try {
      const resp = await fetch(`${PAYMENT_API}/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          packageId: selectedPkg.id,
          method: paymentMethod,
          userPhone: user?.phone || 'guest',
        }),
      });
      const data = await resp.json();

      if (resp.ok && data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return;
      }

      setCheckoutError(
        data.message ||
          'بوابة الدفع الحقيقية غير مربوطة بمفتاح التاجر بعد — لن يتم تفعيل أي باقة بدون تأكيد دفع فعلي من البنك.'
      );
      playTone('wrong');
    } catch {
      setCheckoutError(
        'سيرفر الدفع المحلي غير شغّال أو غير مربوط بمفتاح بوابة ميسّر (Moyasar) أو تاب (Tap). تم منع التفعيل المجاني لحماية مبيعاتك — اتبع خطوات الربط بالأسفل لتفعيل مدى وفيزا وماستركارد وApple Pay وتحويل الأرباح مباشرة لحسابك البنكي.'
      );
      playTone('wrong');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar variant="main" />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 pt-8 pb-16">
        {/* Wallet Balance Header */}
        <section className="rounded-3xl border-2 border-[#151B26] bg-[#C4EFE0] p-6 sm:p-8 shadow-[6px_6px_0px_#151B26] flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#151B26] text-[#C4EFE0] border-2 border-white shadow-[3px_3px_0px_#0D7C66]">
              <Layers className="h-8 w-8" />
            </div>
            <div>
              <div className="text-xs font-black text-[#0A6656]">رصيدك الحالي في منصة من أول</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-display text-4xl sm:text-5xl font-black text-[#151B26]">
                  {user ? user.credits : '١٥'}
                </span>
                <span className="text-sm font-black text-[#151B26]">
                  جولة {user ? '' : '(ترحيبي عند التسجيل)'}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-lg border-[1.5px] border-[#151B26] bg-white px-3 py-1 font-black text-[#151B26]">
                  <Lock className="h-3.5 w-3.5 text-[#D6452D]" />
                  {gatewayStatus.configured
                    ? `بوابة الدفع متصلة (${gatewayStatus.mode === 'live' ? 'فعلي' : 'اختباري'})`
                    : 'حماية الدفع مفعّلة: لا تُشحن الباقات إلا بعد الدفع الفعلي'}
                </span>
              </div>
            </div>
          </div>

          {!user && (
            <Link to="/login" className="btn-ink rounded-xl px-6 py-3 text-xs sm:text-sm font-black self-start sm:self-auto">
              سجّل دخولك أولاً
            </Link>
          )}
        </section>

        {/* Pass Packages Grid */}
        <section className="mt-12">
          <div className="mb-6">
            <h1 className="font-display text-3xl sm:text-4xl font-black text-[#151B26]">
              بطاقات الشحن والباقات
            </h1>
            <p className="mt-1 text-sm font-medium text-slate-600">
              الشراء محمي عبر التحقق البنكي (مدى · فيزا · ماستركارد · Apple Pay · STC Pay) ولا يُضاف الرصيد إلا بعد تأكيد الدفع من البوابة.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {PASS_PACKAGES.map((pkg) => (
              <PassPackageCard
                key={pkg.id}
                pkg={pkg}
                onSelect={(p) => {
                  playTone('click');
                  setCheckoutError(null);
                  setSelectedPkg(p);
                }}
              />
            ))}
          </div>
        </section>

        {/* Merchant Revenue & Saudi Payment Gateway Integration Guide */}
        <section className="mt-14 rounded-3xl poster-card p-6 sm:p-8">
          <div className="flex items-start gap-3.5 mb-5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#151B26] text-[#C4EFE0] border-[1.5px] border-[#151B26]">
              <Building2 className="h-6 w-6" />
            </div>
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-black text-[#151B26]">
                كيف تستقبل الفلوس في حسابك البنكي وتفعّل مدى وفيزا وماستركارد وApple Pay؟
              </h2>
              <p className="mt-1 text-xs sm:text-sm font-medium text-slate-600">
                أرباح المبيعات تتحوّل مباشرةً إلى <strong className="text-[#151B26]">حسابك البنكي السعودي (IBAN)</strong> المربوط بحساب التاجر، وسيرفر الدفع جاهز داخل مشروعك في <code className="rounded bg-[#F7F4ED] px-1.5 py-0.5 font-bold text-[#0D7C66]">server/payment-server.mjs</code>.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs sm:text-sm">
            <div className="rounded-2xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] p-4">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border-[1.5px] border-[#151B26] bg-[#C4EFE0] font-black text-[#151B26] text-xs">
                ١
              </span>
              <h3 className="mt-3 font-black text-[#151B26]">سجّل حساب تاجر سعودي</h3>
              <p className="mt-1 text-slate-700 leading-relaxed font-medium">
                استخرج <strong>وثيقة العمل الحر المجانية</strong> (من freelance.sa) أو استخدم <strong>السجل التجاري</strong> واربط آيبانك البنكي في إحدى البوابات المرخّصة من ساما:
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <a
                  href="https://register.tap.company/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#151B26] bg-white px-2.5 py-1 text-[11px] font-black text-[#0D7C66] hover:bg-[#C4EFE0]"
                >
                  التسجيل في تاب (Tap)
                  <ExternalLink className="h-3 w-3" />
                </a>
                <a
                  href="https://dashboard.moyasar.com/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#151B26] bg-white px-2.5 py-1 text-[11px] font-black text-[#151B26] hover:bg-[#C4EFE0]"
                >
                  التسجيل في مُيسّر
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>

            <div className="rounded-2xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] p-4">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border-[1.5px] border-[#151B26] bg-[#D6452D] font-black text-white text-xs">
                ٢
              </span>
              <h3 className="mt-3 font-black text-[#151B26]">أضف مفتاح الـ API السري</h3>
              <p className="mt-1 text-slate-700 leading-relaxed font-medium">
                انسخ <code className="font-bold text-[#0D7C66]">.env.example</code> إلى <code className="font-bold text-[#0D7C66]">.env</code> وضع المفتاح السري من لوحة تحكم البوابة، ثم شغّل سيرفر الدفع بالأمر <code className="font-bold text-[#D6452D]">npm run payment-server</code>.
              </p>
            </div>

            <div className="rounded-2xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] p-4">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border-[1.5px] border-[#151B26] bg-[#0D7C66] font-black text-white text-xs">
                ٣
              </span>
              <h3 className="mt-3 font-black text-[#151B26]">دفع مؤكد + تسليم تلقائي</h3>
              <p className="mt-1 text-slate-700 leading-relaxed font-medium">
                يُحوَّل المشتري لصفحة الدفع المشفّرة (مدى / فيزا / ماستركارد / Apple Pay / STC Pay)، وفور موافقة البنك تُضاف الجولات تلقائياً وتتحول الأرباح لحسابك!
              </p>
            </div>
          </div>
        </section>

        {/* Invoices */}
        <section className="mt-12">
          <div className="flex items-center gap-2 mb-4">
            <Receipt className="h-5 w-5 text-[#D6452D]" />
            <h2 className="font-display text-xl font-black text-[#151B26]">سجل الفواتير المؤكدة</h2>
          </div>

          {invoices.length === 0 ? (
            <div className="rounded-2xl border-[1.5px] border-[#151B26] bg-white p-6 text-center text-xs font-bold text-slate-500">
              لا توجد عمليات دفع مؤكدة مسجلة حتى الآن.
            </div>
          ) : (
            <div className="space-y-2.5">
              {invoices.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl poster-card px-5 py-3.5 text-xs sm:text-sm"
                >
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="h-4 w-4 text-[#0D7C66] shrink-0" />
                    <div>
                      <div className="font-black text-[#151B26]">
                        {inv.packageTitle} (+{inv.credits} جولة)
                      </div>
                      <div className="text-[11px] font-bold text-slate-500">
                        {inv.id} · {inv.gateway || 'بوابة الدفع'} · {inv.createdAt}
                      </div>
                    </div>
                  </div>
                  <span className="font-black text-[#0D7C66]">{inv.priceSar} ريال</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      <Footer />

      {/* Secure Checkout Modal (STRICT — zero free bypass!) */}
      {selectedPkg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#151B26]/70 p-4 backdrop-blur-sm"
          onClick={() => setSelectedPkg(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border-2 border-[#151B26] bg-white p-6 shadow-[8px_8px_0px_#0D7C66] animate-pop-in"
          >
            <div className="flex items-center justify-between mb-4">
              <span className="inline-flex items-center gap-1.5 text-xs font-black text-[#151B26]">
                <Lock className="h-4 w-4 text-[#D6452D]" />
                إتمام الدفع الآمن — مدى / فيزا / Apple Pay
              </span>
              <button
                type="button"
                onClick={() => setSelectedPkg(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border-[1.5px] border-[#151B26] bg-[#F7F4ED] text-[#151B26]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-2xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] p-4 flex items-center justify-between">
              <div>
                <div className="text-base font-black text-[#151B26]">{selectedPkg.tierName}</div>
                <div className="text-xs font-bold text-slate-600">{selectedPkg.titleAr}</div>
              </div>
              <div className="font-display text-2xl font-black text-[#0D7C66]">
                {selectedPkg.priceAr} ريال
              </div>
            </div>

            <div className="mt-5">
              <div className="text-xs font-black text-[#151B26] mb-2">اختر وسيلة الدفع</div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'mada', label: 'مدى / فيزا' },
                  { id: 'apple', label: 'Apple Pay' },
                  { id: 'stc', label: 'STC Pay' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id as 'mada' | 'apple' | 'stc')}
                    className={`rounded-xl border-[1.5px] border-[#151B26] py-2.5 text-xs font-black transition ${
                      paymentMethod === m.id
                        ? 'bg-[#0D7C66] text-white shadow-[2px_2px_0px_#151B26]'
                        : 'bg-white text-[#151B26] hover:bg-[#F7F4ED]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {checkoutError && (
              <div className="mt-4 rounded-xl border-[1.5px] border-[#151B26] bg-[#FEF3DC] p-3.5 text-xs font-bold leading-relaxed text-[#151B26] flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 text-[#B45309] shrink-0 mt-0.5" />
                <span>{checkoutError}</span>
              </div>
            )}

            <button
              type="button"
              disabled={submitting}
              onClick={handleProceedToRealPayment}
              className="mt-5 btn-mint w-full inline-flex items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-black"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>جاري إنشاء فاتورة الدفع الآمنة...</span>
                </>
              ) : (
                <>
                  <span>الانتقال للدفع ({selectedPkg.priceAr} ريال)</span>
                  <ExternalLink className="h-4 w-4" />
                </>
              )}
            </button>

            <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] font-bold text-slate-600">
              <ShieldCheck className="h-3.5 w-3.5 text-[#0D7C66]" />
              لن تُضاف الجولات لحسابك إلا بعد تأكيد الدفع البنكي الفعلي
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
