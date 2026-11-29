import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpLeft,
  ChevronDown,
  MessageSquarePlus,
  CheckCircle2,
  X,
  Headphones,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { FAQ_ITEMS } from '../data/siteContent';
import { useApp } from '../context/AppContext';

export const HelpCenterPage: React.FC = () => {
  const { user, tickets, createTicket, playTone } = useApp();
  const [openFaqId, setOpenFaqId] = useState<string | null>('faq-1');
  const [ticketModalOpen, setTicketModalOpen] = useState(false);

  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('استفسار حول الألعاب والكتالوجات');
  const [message, setMessage] = useState('');

  const handleSubmitTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) return;
    playTone('correct');
    createTicket(subject.trim(), category, message.trim());
    setSubject('');
    setMessage('');
    setTicketModalOpen(false);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar variant="main" />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 pt-10 pb-16">
        <section className="pb-8 border-b-2 border-[#111318]/15">
          <h1 className="font-display text-4xl sm:text-5xl font-black text-[#111318]">
            مركز المساعدة
          </h1>
          <p className="mt-2.5 text-sm sm:text-base font-medium text-slate-600">
            عندك سؤال أو اقتراح لكتالوج جديد؟ فريق «من أول» جاهز لمساعدتك.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => {
                playTone('click');
                setTicketModalOpen(true);
              }}
              className="btn-mint inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-black"
            >
              <span>إنشاء تذكرة جديدة</span>
              <ArrowUpLeft className="h-4 w-4" />
            </button>
            <a
              href="#my-tickets"
              className="text-sm font-black text-[#111318] hover:text-[#FF4B2B] transition"
            >
              تذاكري ({tickets.length})
            </a>
          </div>
        </section>

        <section id="my-tickets" className="mt-10 scroll-mt-24">
          <h2 className="font-display text-2xl font-black text-[#111318]">تذاكري</h2>
          <p className="mt-1 text-xs sm:text-sm font-medium text-slate-600">
            تابع حالة تذاكرك وردود الدعم الفني مباشرة.
          </p>

          {tickets.length === 0 ? (
            <div className="mt-5 rounded-2xl poster-card p-10 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-[#111318] bg-[#10E2B0] text-[#111318]">
                <Headphones className="h-7 w-7" />
              </div>
              <h3 className="mt-4 text-lg font-black text-[#111318]">لا توجد تذاكر حالياً</h3>
              <p className="mt-1.5 text-xs sm:text-sm font-medium text-slate-600 max-w-md mx-auto">
                افتح تذكرة جديدة لطلب دعم فني أو اقتراح كتالوج أسئلة نضيفه في التحديثات القادمة.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setTicketModalOpen(true)}
                  className="btn-mint rounded-xl px-6 py-2.5 text-xs font-black"
                >
                  فتح تذكرة الآن
                </button>
                {!user && (
                  <Link to="/login" className="btn-ghost-arena rounded-xl px-5 py-2.5 text-xs font-black">
                    تسجيل الدخول
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <div className="mt-5 space-y-3">
              {tickets.map((tk) => (
                <div key={tk.id} className="rounded-2xl poster-card p-5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-black text-[#1D4ED8]">{tk.id}</span>
                      <span className="rounded-md border border-[#111318]/20 bg-[#FAF6EE] px-2 py-0.5 text-[11px] font-bold text-[#111318]">
                        {tk.category}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-lg border-2 border-[#111318] bg-[#10E2B0] px-3 py-0.5 text-[11px] font-black text-[#111318]">
                      <CheckCircle2 className="h-3 w-3" />
                      {tk.status}
                    </span>
                  </div>
                  <h3 className="text-base font-black text-[#111318]">{tk.subject}</h3>
                  <p className="text-xs font-medium text-slate-600">{tk.message}</p>
                  {tk.reply && (
                    <div className="mt-3 rounded-xl border-2 border-[#111318] bg-[#E6FFF8] p-3 text-xs font-bold text-[#111318]">
                      <strong className="text-[#0B8A6B]">رد مركز المساعدة:</strong> {tk.reply}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="mt-14">
          <h2 className="font-display text-2xl font-black text-[#111318] mb-5">الأسئلة الشائعة</h2>
          <div className="space-y-3">
            {FAQ_ITEMS.map((faq) => {
              const isOpen = openFaqId === faq.id;
              return (
                <div key={faq.id} className="rounded-2xl poster-card overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      playTone('click');
                      setOpenFaqId(isOpen ? null : faq.id);
                    }}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-right hover:bg-[#FAF6EE]"
                  >
                    <span className="text-sm sm:text-base font-black text-[#111318]">{faq.question}</span>
                    <ChevronDown
                      className={`h-4 w-4 text-[#FF4B2B] shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t-2 border-[#111318]/10 px-5 py-4 text-xs sm:text-sm font-medium leading-relaxed text-slate-700 animate-pop-in">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <Footer />

      {ticketModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111318]/75 p-4 backdrop-blur-sm"
          onClick={() => setTicketModalOpen(false)}
        >
          <form
            onSubmit={handleSubmitTicket}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border-[3px] border-[#111318] bg-white p-6 space-y-4 shadow-[8px_8px_0px_#10E2B0] animate-pop-in"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-black text-[#111318] flex items-center gap-2">
                <MessageSquarePlus className="h-5 w-5 text-[#FF4B2B]" />
                تذكرة مساعدة جديدة
              </h3>
              <button type="button" onClick={() => setTicketModalOpen(false)} className="text-slate-600 hover:text-[#111318]">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-black text-[#111318] mb-1.5">الموضوع</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border-2 border-[#111318] bg-[#FAF6EE] px-3.5 py-2.5 text-sm font-bold text-[#111318]"
              >
                <option>استفسار حول الألعاب والكتالوجات</option>
                <option>الباقات والرصيد</option>
                <option>ساحة البث المباشر</option>
                <option>اقتراح كتالوج جديد</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-black text-[#111318] mb-1.5">العنوان</label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="ملخص سريع..."
                className="w-full rounded-xl border-2 border-[#111318] bg-[#FAF6EE] px-3.5 py-2.5 text-sm font-bold text-[#111318] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-black text-[#111318] mb-1.5">التفاصيل</label>
              <textarea
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="اكتب رسالتك هنا..."
                className="w-full rounded-xl border-2 border-[#111318] bg-[#FAF6EE] px-3.5 py-2.5 text-sm font-bold text-[#111318] focus:bg-white focus:outline-none"
              />
            </div>

            <button type="submit" className="btn-mint w-full rounded-xl py-3 text-sm font-black">
              إرسال التذكرة
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
