import React, { useState } from 'react';
import { ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const CookieBanner: React.FC = () => {
  const { cookieChoice, setCookieChoice, showToast } = useApp();
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [analyticsOn, setAnalyticsOn] = useState(true);

  if (cookieChoice && cookieChoice.length > 0) return null;

  return (
    <div className="fixed bottom-4 inset-x-4 z-40 mx-auto max-w-4xl animate-pop-in">
      <div className="rounded-2xl border-2 border-[#111318] bg-white p-4 sm:p-5 shadow-[6px_6px_0px_#111318]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#10D9A3] text-[#0B1E1A] border-2 border-[#1E1730]">
              <ShieldCheck className="h-5 w-5 text-[#0B1E1A]" style={{ color: '#0B1E1A' }} />
            </div>
            <div>
              <h3 className="text-sm font-black text-[#111318]">تفضيلات الخصوصية في من أول</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                نحفظ جولاتك وسجل منع تكرار الأسئلة محلياً على متصفحك لتجربة أسرع وأسلس، ويمكنك التحكم فيها بأي وقت.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setCookieChoice('all');
                showToast('تم حفظ تفضيلات الخصوصية.', 'info');
              }}
              className="rounded-xl btn-mint px-4 py-2 text-xs font-black"
            >
              موافق
            </button>
            <button
              type="button"
              onClick={() => {
                setCookieChoice('essential');
                showToast('تم تفعيل التخزين الأساسي فقط.', 'info');
              }}
              className="btn-ghost-arena interactive-pill rounded-xl px-3.5 py-2 text-xs font-extrabold"
            >
              الأساسية فقط
            </button>
            <button
              type="button"
              onClick={() => setCustomizeOpen((v) => !v)}
              className="interactive-pill inline-flex items-center gap-1 rounded-xl border-2 border-[#1E1730]/30 dark:border-[#4C3D70] px-3 py-2 text-xs font-bold text-[#1A1526] dark:text-[#DDD6FE] hover:border-[#7C3AED] transition"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              خيارات
            </button>
          </div>
        </div>

        {customizeOpen && (
          <div className="mt-4 border-t-2 border-[#111318]/10 pt-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 text-[#111318] font-bold">
                <input type="checkbox" checked disabled className="accent-[#10E2B0]" />
                <span>التخزين الأساسي (حفظ الجولات ومنع التكرار — مطلوب)</span>
              </label>
              <label className="flex items-center gap-2 text-[#111318] font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={analyticsOn}
                  onChange={(e) => setAnalyticsOn(e.target.checked)}
                  className="accent-[#FF4B2B]"
                />
                <span>إحصائيات تحسين الأداء</span>
              </label>
            </div>
            <button
              type="button"
              onClick={() => {
                setCookieChoice(analyticsOn ? 'all' : 'essential');
                setCustomizeOpen(false);
                showToast('تم حفظ اختياراتك بنجاح.', 'success');
              }}
              className="rounded-lg btn-mint px-4 py-1.5 font-black"
            >
              حفظ التفضيل
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
