import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Wand2, PlusCircle, Sparkles, ArrowLeft, Camera, CheckCircle2 } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { ALL_CATALOGS } from '../data/catalogs';
import { ARABIC_BOARD_LETTERS } from '../data/lettersQuestions';
import { useApp } from '../context/AppContext';

export const StudioPage: React.FC = () => {
  const {
    customQAQuestions,
    addCustomQAQuestion,
    customLetterQuestions,
    addCustomLetterQuestion,
    playTone,
    showToast,
  } = useApp();

  const [tab, setTab] = useState<'qa' | 'letters'>('qa');
  const [qaCatId, setQaCatId] = useState(ALL_CATALOGS[0].id);
  const [qaPoints, setQaPoints] = useState<200 | 400 | 600>(400);
  const [qaQuestion, setQaQuestion] = useState('');
  const [qaAnswer, setQaAnswer] = useState('');
  const [qaHint, setQaHint] = useState('');
  const [qaImageUrl, setQaImageUrl] = useState('');
  const [justAddedId, setJustAddedId] = useState<string | null>(null);

  const [letter, setLetter] = useState('أ');
  const [letterQuestion, setLetterQuestion] = useState('');
  const [letterAnswer, setLetterAnswer] = useState('');

  const handleAddQA = (e: React.FormEvent) => {
    e.preventDefault();
    if (!qaQuestion.trim() || !qaAnswer.trim()) return;
    playTone('correct');
    const newId = `custom-qa-${Date.now()}`;
    addCustomQAQuestion({
      id: newId,
      catalogId: qaCatId,
      points: qaPoints,
      slot: 0,
      question: qaQuestion.trim(),
      answer: qaAnswer.trim(),
      hint: qaHint.trim() || undefined,
      imageUrl: qaImageUrl.trim() || undefined,
    });
    setJustAddedId(newId);
    setTimeout(() => setJustAddedId(null), 2400);
    showToast('تمت إضافة سؤالك الفردي بنجاح إلى الكتالوج!', 'success');
    setQaQuestion('');
    setQaAnswer('');
    setQaHint('');
    setQaImageUrl('');
  };

  const handleAddLetter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!letterQuestion.trim() || !letterAnswer.trim()) return;
    playTone('correct');
    const newId = `custom-lt-${Date.now()}`;
    addCustomLetterQuestion({
      id: newId,
      letter,
      catalogId: ALL_CATALOGS[0].id,
      catalogTitle: 'أسئلة مصنعك الخاص',
      question: letterQuestion.trim(),
      answer: letterAnswer.trim(),
    });
    setJustAddedId(newId);
    setTimeout(() => setJustAddedId(null), 2400);
    showToast(`تمت إضافة سؤال حرف «${letter}» إلى سباق المسار!`, 'success');
    setLetterQuestion('');
    setLetterAnswer('');
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar variant="main" />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 pt-8 pb-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <span className="badge-mint inline-flex items-center gap-1.5 rounded-xl border-[1.5px] border-[#1E1730] px-3 py-1 text-xs font-black">
              <Wand2 className="h-3.5 w-3.5" />
              مصنع الأسئلة · من أول
            </span>
            <h1 className="mt-2.5 font-display text-3xl sm:text-4xl font-black text-[#1A1526]">
              أضف <span className="text-[#5B21B6] dark:text-[#C4B5FD]">أسئلتك الخاصة</span> للجلسة
            </h1>
            <p className="mt-1 text-sm font-medium text-slate-600">
              أضف سؤالاً فردياً مخصصاً لأي كتالوج (مع صورة اختيارية) أو أنشئ أسئلة حروف خاصة بك لسباق المسار!
            </p>
          </div>
          <Link
            to="/arena"
            onClick={() => playTone('click')}
            className="btn-lavender interactive-pill inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-black self-start sm:self-auto"
          >
            <span>جرّبها في الساحة</span>
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </div>

        {/* Clean 2-Tab Switcher: Individual QA & Letters Race ONLY */}
        <div className="inline-flex flex-wrap rounded-2xl border-2 border-[#1E1730] bg-[#EDE8F5] dark:bg-[#1B162A] p-1.5 mb-6 shadow-[3px_3px_0px_#1E1730] dark:shadow-[3px_3px_0px_#090610] gap-1.5">
          <button
            type="button"
            onClick={() => {
              playTone('click');
              setTab('qa');
            }}
            className={`interactive-pill rounded-xl px-5 py-2.5 text-xs sm:text-sm font-black transition ${
              tab === 'qa'
                ? 'bg-[#5B21B6] text-white shadow-[2px_2px_0px_#151B26]'
                : 'text-[#1A1526] dark:text-[#C4BBD6] hover:bg-black/5 dark:hover:bg-white/10'
            }`}
          >
            الأسئلة الفردية ({customQAQuestions.length})
          </button>
          <button
            type="button"
            onClick={() => {
              playTone('click');
              setTab('letters');
            }}
            className={`interactive-pill rounded-xl px-5 py-2.5 text-xs sm:text-sm font-black transition ${
              tab === 'letters'
                ? 'bg-[#D6452D] text-white shadow-[2px_2px_0px_#151B26]'
                : 'text-[#1A1526] dark:text-[#C4BBD6] hover:bg-black/5 dark:hover:bg-white/10'
            }`}
          >
            أسئلة سباق المسار ({customLetterQuestions.length})
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6">
            {tab === 'qa' && (
              <form
                onSubmit={handleAddQA}
                className="rounded-3xl poster-card p-6 space-y-4 animate-stagger-up"
              >
                <h2 className="text-lg font-black text-[#1A1526] flex items-center gap-2">
                  <PlusCircle className="h-5 w-5 text-[#5B21B6] dark:text-[#C4B5FD]" />
                  إضافة سؤال فردي إلى أحد الـ {ALL_CATALOGS.length} كتالوجاً
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-black text-[#1A1526] mb-1.5">الكتالوج</label>
                    <select
                      value={qaCatId}
                      onChange={(e) => setQaCatId(e.target.value)}
                      className="w-full rounded-xl border-[1.5px] border-[#1E1730] bg-[#E3DCF0] px-3 py-2.5 text-xs font-bold text-[#1A1526]"
                    >
                      {ALL_CATALOGS.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-black text-[#1A1526] mb-1.5">القيمة والصعوبة</label>
                    <select
                      value={qaPoints}
                      onChange={(e) => setQaPoints(Number(e.target.value) as 200 | 400 | 600)}
                      className="w-full rounded-xl border-[1.5px] border-[#1E1730] bg-[#E3DCF0] px-3 py-2.5 text-xs font-bold text-[#1A1526]"
                    >
                      <option value={200}>٢٠٠ نقطة (سهل)</option>
                      <option value={400}>٤٠٠ نقطة (متوسط)</option>
                      <option value={600}>٦٠٠ نقطة (صعب)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-black text-[#1A1526] mb-1.5">نص السؤال</label>
                  <textarea
                    rows={3}
                    required
                    value={qaQuestion}
                    onChange={(e) => setQaQuestion(e.target.value)}
                    placeholder="اكتب سؤالك المميز هنا..."
                    className="w-full rounded-xl border-[1.5px] border-[#1E1730] bg-[#E3DCF0] px-3.5 py-2.5 text-sm font-bold text-[#1A1526] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-[#1A1526] mb-1.5">الإجابة الصحيحة</label>
                  <input
                    type="text"
                    required
                    value={qaAnswer}
                    onChange={(e) => setQaAnswer(e.target.value)}
                    placeholder="اكتب الإجابة..."
                    className="w-full rounded-xl border-[1.5px] border-[#1E1730] bg-[#E3DCF0] px-3.5 py-2.5 text-sm font-bold text-[#1A1526] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-black text-[#1A1526] mb-1.5">تلميح (اختياري)</label>
                    <input
                      type="text"
                      value={qaHint}
                      onChange={(e) => setQaHint(e.target.value)}
                      placeholder="تلميح لبطاقة التلميح..."
                      className="w-full rounded-xl border-[1.5px] border-[#1E1730] bg-[#E3DCF0] px-3.5 py-2.5 text-xs font-bold text-[#1A1526] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
                    />
                  </div>
                  <div>
                    <label className="flex items-center gap-1 text-xs font-black text-[#1A1526] mb-1.5">
                      <Camera className="h-3.5 w-3.5 text-[#0D7C66] dark:text-[#6EE7B7]" />
                      رابط صورة للسؤال (اختياري)
                    </label>
                    <input
                      type="url"
                      dir="ltr"
                      value={qaImageUrl}
                      onChange={(e) => setQaImageUrl(e.target.value)}
                      placeholder="https://... أو /assets/..."
                      className="w-full rounded-xl border-[1.5px] border-[#1E1730] bg-[#E3DCF0] px-3.5 py-2.5 text-xs font-bold text-[#1A1526] focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="btn-mint interactive-pill w-full rounded-xl py-3 text-sm font-black"
                >
                  حفظ وإضافة للكتالوج
                </button>
              </form>
            )}

            {tab === 'letters' && (
              <form
                onSubmit={handleAddLetter}
                className="rounded-3xl poster-card p-6 space-y-4 animate-stagger-up"
              >
                <h2 className="text-lg font-black text-[#1A1526] flex items-center gap-2">
                  <PlusCircle className="h-5 w-5 text-[#D6452D]" />
                  إضافة سؤال حرف إلى سباق المسار
                </h2>

                <div>
                  <label className="block text-xs font-black text-[#1A1526] mb-1.5">اختر الحرف</label>
                  <div className="flex flex-wrap gap-1.5">
                    {ARABIC_BOARD_LETTERS.map((ltr) => (
                      <button
                        key={ltr}
                        type="button"
                        onClick={() => {
                          playTone('click');
                          setLetter(ltr);
                        }}
                        className={`interactive-pill h-9 w-9 rounded-lg border-[1.5px] text-sm font-black transition ${
                          letter === ltr
                            ? 'bg-[#D6452D] text-white border-[#1E1730] shadow-[2px_2px_0px_#1E1730] scale-105'
                            : 'bg-[#E3DCF0] dark:bg-[#261E3C] text-[#1A1526] dark:text-[#F3EFFA] border-[#1E1730]/30 dark:border-[#4C3D70] hover:border-[#D6452D]'
                        }`}
                      >
                        {ltr}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-black text-[#1A1526] mb-1.5">
                    نص السؤال (إجابته تبدأ بحرف «{letter}»)
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={letterQuestion}
                    onChange={(e) => setLetterQuestion(e.target.value)}
                    placeholder={`سؤال تكون إجابته بحرف ${letter}...`}
                    className="w-full rounded-xl border-[1.5px] border-[#1E1730] bg-[#E3DCF0] px-3.5 py-2.5 text-sm font-bold text-[#1A1526] focus:outline-none focus:ring-2 focus:ring-[#D6452D]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-[#1A1526] mb-1.5">الإجابة الصحيحة</label>
                  <input
                    type="text"
                    required
                    value={letterAnswer}
                    onChange={(e) => setLetterAnswer(e.target.value)}
                    placeholder={`إجابة تبدأ بحرف ${letter}`}
                    className="w-full rounded-xl border-[1.5px] border-[#1E1730] bg-[#E3DCF0] px-3.5 py-2.5 text-sm font-bold text-[#1A1526] focus:outline-none focus:ring-2 focus:ring-[#D6452D]"
                  />
                </div>

                <button
                  type="submit"
                  className="btn-coral interactive-pill w-full rounded-xl py-3 text-sm font-black"
                >
                  حفظ السؤال لحرف «{letter}»
                </button>
              </form>
            )}
          </div>

          <div className="lg:col-span-6 rounded-3xl poster-card p-6">
            <h3 className="text-base font-black text-[#1A1526] flex items-center gap-2 mb-4">
              <Sparkles className="h-4 w-4 text-[#0D7C66] dark:text-[#6EE7B7]" />
              أسئلتك الخاصة المضافة ({tab === 'letters' ? customLetterQuestions.length : customQAQuestions.length})
            </h3>

            {tab === 'qa' ? (
              customQAQuestions.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#1E1730]/30 dark:border-[#4C3D70] p-6 text-center">
                  <p className="text-xs font-bold text-slate-600">
                    لم تضف أسئلة فردية بعد — اكتب سؤالك الأول من النموذج وسينضم مباشرة إلى الكتالوج في جلساتك!
                  </p>
                </div>
              ) : (
                <div className="space-y-3 max-h-[520px] overflow-y-auto pl-1">
                  {customQAQuestions.slice(0, 50).map((q) => (
                    <div
                      key={q.id}
                      className={`rounded-xl border border-[#1E1730]/20 dark:border-[#4C3D70] bg-[#E3DCF0] dark:bg-[#251E38] p-3.5 transition ${
                        justAddedId === q.id ? 'ring-2 ring-[#10D9A3] animate-pill-pop' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] text-[#0D7C66] dark:text-[#6EE7B7] font-black">
                        <span className="inline-flex items-center gap-1">
                          {justAddedId === q.id && <CheckCircle2 className="h-3.5 w-3.5" />}
                          {ALL_CATALOGS.find((c) => c.id === q.catalogId)?.title}
                        </span>
                        <span>
                          {q.points} نقطة {q.imageUrl ? '· 📸 صورة' : ''}
                        </span>
                      </div>
                      <div className="mt-1 text-sm font-black text-[#1A1526]">{q.question}</div>
                      <div className="mt-1 text-xs font-bold text-slate-600">الإجابة: {q.answer}</div>
                    </div>
                  ))}
                </div>
              )
            ) : customLetterQuestions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#1E1730]/30 dark:border-[#4C3D70] p-6 text-center">
                <p className="text-xs font-bold text-slate-600">
                  لم تضف أسئلة حروف بعد — اختر حرفاً وأنشئ سؤالك الأول لسباق المسار!
                </p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[520px] overflow-y-auto pl-1">
                {customLetterQuestions.map((q) => (
                  <div
                    key={q.id}
                    className={`rounded-xl border border-[#1E1730]/20 dark:border-[#4C3D70] bg-[#E3DCF0] dark:bg-[#251E38] p-3.5 transition ${
                      justAddedId === q.id ? 'ring-2 ring-[#D6452D] animate-pill-pop' : ''
                    }`}
                  >
                    <div className="text-[11px] font-black text-[#D6452D] dark:text-[#FF8A75]">
                      حرف «{q.letter}»
                    </div>
                    <div className="mt-1 text-sm font-black text-[#1A1526]">{q.question}</div>
                    <div className="mt-1 text-xs font-bold text-[#0D7C66] dark:text-[#6EE7B7]">
                      الإجابة: {q.answer}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};
