import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpLeft } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useApp } from '../context/AppContext';

export const Footer: React.FC = () => {
  const { setCookieChoice, showToast } = useApp();

  return (
    <footer className="mt-20 bg-[#1B162A] text-[#F1EDF9] border-t-2 border-[#0E0B17]">
      <div className="sadu-ribbon" />
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          {/* Brand Column */}
          <div className="md:col-span-5 space-y-4">
            <Link to="/">
              <BrandLogo size="md" tone="dark" />
            </Link>
            <p className="text-sm leading-relaxed text-slate-300 max-w-sm">
              منصة «من أول» للألعاب الجماعية التفاعلية — تجمع ٧١ كتالوجاً بصور احترافية و١٬٢٧٨ سؤالاً غير متكرر بمستويات متوازنة وممتعة (٢٠٠ سهل · ٤٠٠ متوسط · ٦٠٠ صعب).
            </p>
            <div className="flex items-center gap-3 pt-1 text-xs font-extrabold">
              {['X', 'TikTok', 'Instagram', 'YouTube'].map((social) => (
                <a
                  key={social}
                  href={`#${social.toLowerCase()}`}
                  onClick={(e) => {
                    e.preventDefault();
                    showToast(`حساب من أول الرسمي على ${social}: @minawwal_play`, 'info');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/5 px-2.5 py-1.5 text-slate-200 hover:bg-[#0D7C66] hover:text-white hover:border-[#0D7C66] transition"
                >
                  <span>{social}</span>
                  <ArrowUpLeft className="h-3 w-3" />
                </a>
              ))}
            </div>
          </div>

          {/* Games Column */}
          <div className="md:col-span-3 space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-[#7CE3C6]">الألعاب والكتالوجات</h4>
            <ul className="space-y-2 text-sm text-slate-300">
              <li><Link to="/games/qa/play" className="hover:text-[#7CE3C6] transition">تحدّي اللوحة (سؤال وجواب)</Link></li>
              <li><Link to="/games/letters/play" className="hover:text-[#7CE3C6] transition">سباق المسار (خلية الحروف)</Link></li>
              <li><Link to="/games/mafia/play" className="hover:text-[#7CE3C6] transition">ليلة الشك (المافيا)</Link></li>
              <li><Link to="/games/lies/play" className="hover:text-[#7CE3C6] transition">صندوق الأكاذيب (جديد)</Link></li>
              <li><Link to="/games/outsider/play" className="hover:text-[#7CE3C6] transition">من برا السالفة؟ (جديد)</Link></li>
              <li><Link to="/games/bomb/play" className="hover:text-[#7CE3C6] transition">سباق القنبلة (جديد)</Link></li>
              <li><Link to="/games/scale/play" className="hover:text-[#7CE3C6] transition">مقياس الطيف 🎯 (جديد)</Link></li>
              <li><Link to="/games/whoami/play" className="hover:text-[#7CE3C6] transition">مين أنا؟ 🪪 (جديد)</Link></li>
              <li><Link to="/games/radar/play" className="hover:text-[#7CE3C6] transition">رادار الشفرة 🛰️ (جديد)</Link></li>
              <li><Link to="/catalogs" className="hover:text-[#7CE3C6] transition">مكتبة الـ ٧١ كتالوج</Link></li>
              <li><Link to="/chat-play" className="hover:text-[#7CE3C6] transition">ساحة البث المباشر</Link></li>
            </ul>
          </div>

          {/* Support Column */}
          <div className="md:col-span-4 space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-[#F48A75]">منصتك وحسابك</h4>
            <ul className="space-y-2 text-sm text-slate-300">
              <li><Link to="/mygames" className="hover:text-[#7CE3C6] transition">جولاتي المحفوظة</Link></li>
              <li><Link to="/topup" className="hover:text-[#7CE3C6] transition">بطاقات الشحن والباقات</Link></li>
              <li><Link to="/studio" className="hover:text-[#7CE3C6] transition">مصنع الأسئلة</Link></li>
              <li><Link to="/how-to-play" className="hover:text-[#7CE3C6] transition">دليل اللعب السريع</Link></li>
              <li><Link to="/helpcenter" className="hover:text-[#7CE3C6] transition">مركز المساعدة</Link></li>
            </ul>
          </div>
        </div>

        {/* Bottom Legal Bar */}
        <div className="mt-10 flex flex-col gap-4 border-t border-white/15 pt-6 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between">
          <p>© ٢٠٢٦ منصة من أول — جميع الحقوق محفوظة.</p>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/terms-and-conditions" className="hover:text-white transition">الشروط والأحكام</Link>
            <Link to="/privacy-policy" className="hover:text-white transition">سياسة الخصوصية</Link>
            <Link to="/delete-account" className="hover:text-white transition">إدارة وحذف البيانات</Link>
            <button
              type="button"
              onClick={() => {
                setCookieChoice('');
                showToast('يمكنك تعديل تفضيلات الخصوصية من الشريط السفلي.', 'info');
              }}
              className="hover:text-[#7CE3C6] transition"
            >
              تفضيلات الخصوصية
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
