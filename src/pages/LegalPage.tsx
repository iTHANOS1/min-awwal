import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ShieldAlert } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { useApp } from '../context/AppContext';

interface LegalPageProps {
  kind: 'terms' | 'privacy' | 'delete';
}

export const LegalPage: React.FC<LegalPageProps> = ({ kind }) => {
  const { logoutUser, showToast } = useApp();

  const content = {
    terms: {
      title: 'الشروط والأحكام',
      body: [
        'باستخدامك لمنصة «من أول» فإنك توافق على استخدام الألعاب والكتالوجات للأغراض الترفيهية الشخصية وللبثوث المباشرة التفاعلية.',
        'بطاقات الرصيد صالحة لجميع ألعاب المنصة ومكتبة الـ ٧١ كتالوجاً بصورها الاحترافية.',
        'تُحفظ جولاتك الجارية تلقائياً لاستكمالها في أي وقت دون أي خصم إضافي.',
      ],
    },
    privacy: {
      title: 'سياسة الخصوصية',
      body: [
        'تُحفظ جميع بيانات الجولات، الأسئلة المخصصة من مصنع الأسئلة، وإعدادات الصوت محلياً داخل متصفحك فقط.',
        'لا نشارك أي بيانات مع أطراف خارجية، ويمكنك حذف بياناتك المحلية في أي لحظة.',
      ],
    },
    delete: {
      title: 'إدارة وحذف البيانات المحلية',
      body: [
        'يمكنك مسح بيانات حسابك المحلي وجولاتك وأسئلتك المخصصة المخزنة على هذا المتصفح بضغطة زر.',
      ],
    },
  }[kind];

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar variant="main" />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 sm:px-6 pt-8 pb-16">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-600 mb-6">
          <Link to="/" className="hover:text-[#1D4ED8]">الرئيسية</Link>
          <ChevronLeft className="h-3.5 w-3.5" />
          <span className="text-[#111318] font-black">{content.title}</span>
        </div>

        <div className="rounded-3xl poster-card p-6 sm:p-9 space-y-5">
          <h1 className="font-display text-3xl font-black text-[#111318]">{content.title}</h1>
          {content.body.map((p, i) => (
            <p key={i} className="text-sm font-medium leading-relaxed text-slate-700">
              {p}
            </p>
          ))}

          {kind === 'delete' && (
            <div className="pt-4 border-t-2 border-[#111318]/10">
              <button
                type="button"
                onClick={() => {
                  localStorage.removeItem('min_awwal_arena_v2');
                  localStorage.removeItem('min_awwal_arena_v3');
                  logoutUser();
                  showToast('تم مسح جميع البيانات المحلية بنجاح.', 'info');
                }}
                className="btn-coral inline-flex items-center gap-2 rounded-xl px-5 py-3 text-xs font-black"
              >
                <ShieldAlert className="h-4 w-4" />
                مسح البيانات المحلية نهائياً
              </button>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
};
