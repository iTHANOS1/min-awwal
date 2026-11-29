import React from 'react';
import { Link } from 'react-router-dom';
import { Play, Trash2, BookmarkCheck, Sparkles, ArrowLeft, ShieldCheck } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { useApp } from '../context/AppContext';

export const MyGamesPage: React.FC = () => {
  const { savedRounds, deleteRound, playTone } = useApp();

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar variant="main" />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 pt-8 pb-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-lg border-[1.5px] border-[#151B26] bg-[#C4EFE0] px-3 py-1 text-xs font-black text-[#151B26]">
              <BookmarkCheck className="h-3.5 w-3.5 text-[#0D7C66]" />
              سجل جولاتك المحمية من التكرار
            </span>
            <h1 className="mt-2.5 font-display text-3xl sm:text-4xl font-black text-[#151B26]">
              جولاتي المحفوظة
            </h1>
            <p className="mt-1 text-sm font-medium text-slate-600">
              استأنف أي جولة بدأتها بدون خصم إضافي — وكل أسئلة الجولات المحفوظة هنا محجوزة تلقائياً لمنع تكرارها في أي جولة جديدة!
            </p>
          </div>
          <Link
            to="/arena"
            className="btn-mint inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs sm:text-sm font-black self-start sm:self-auto"
          >
            <span>ابدأ جولة جديدة</span>
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </div>

        {savedRounds.length === 0 ? (
          <div className="rounded-3xl poster-card p-10 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border-[1.5px] border-[#151B26] bg-[#C4EFE0] text-[#0D7C66]">
              <Sparkles className="h-8 w-8" />
            </div>
            <h2 className="mt-4 font-display text-xl font-black text-[#151B26]">
              لا توجد جولات محفوظة بعد
            </h2>
            <p className="mt-2 text-sm font-medium text-slate-600 max-w-md mx-auto">
              بمجرد بدء أي جولة في «تحدّي اللوحة» أو «سباق المسار» تنحفظ تلقائياً هنا لمتابعتها لاحقاً ومنع تكرار أسئلتها.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link to="/games/qa/play" className="btn-mint rounded-xl px-6 py-2.5 text-xs font-black">
                تحدّي اللوحة (سؤال وجواب)
              </Link>
              <Link to="/games/letters/play" className="btn-coral rounded-xl px-6 py-2.5 text-xs font-black">
                سباق المسار (خلية الحروف)
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {savedRounds.map((round) => {
              const resumeUrl =
                round.type === 'qa'
                  ? `/games/qa/play?resume=${round.id}`
                  : `/games/letters/play?resume=${round.id}`;

              const reservedCount =
                round.type === 'qa' && round.boardQuestions
                  ? Object.values(round.boardQuestions).reduce((acc, arr) => acc + arr.length, 0)
                  : round.type === 'qa'
                  ? round.answeredIds.length
                  : 0;

              const progressText =
                round.type === 'qa'
                  ? `${round.answeredIds.length} / ${round.categoryIds.length * 6} سؤال · النتيجة: ${round.team1Score} — ${round.team2Score}`
                  : `${round.owners.filter((o) => o !== 0).length} / ٢٥ خلية · ${round.winner !== 0 ? 'مكتملة 🏆' : 'جارية'}`;

              return (
                <div
                  key={round.id}
                  className="rounded-2xl poster-card poster-card-hover p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded-lg border-[1.5px] border-[#151B26] px-2.5 py-0.5 text-[11px] font-black ${
                          round.type === 'qa'
                            ? 'bg-[#C4EFE0] text-[#151B26]'
                            : 'bg-[#D6452D] text-white'
                        }`}
                      >
                        {round.type === 'qa' ? 'تحدّي اللوحة' : 'سباق المسار'}
                      </span>
                      <span className="text-[11px] font-bold text-slate-500">{round.updatedAt}</span>
                    </div>
                    <h3 className="mt-3 text-lg font-black text-[#151B26]">{round.title}</h3>
                    <p className="mt-1 text-xs font-bold text-slate-600">{progressText}</p>
                    {round.type === 'qa' && reservedCount > 0 && (
                      <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-[#0D7C66]/30 bg-[#E6F7F2] px-2.5 py-1 text-[11px] font-black text-[#0D7C66]">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>محجوزة من التكرار في الجولات الجديدة: {reservedCount} سؤال</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-[#151B26]/10">
                    <Link
                      to={resumeUrl}
                      onClick={() => playTone('click')}
                      className="btn-mint inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-black"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>استئناف الجولة</span>
                    </Link>

                    <button
                      type="button"
                      onClick={() => deleteRound(round.id)}
                      className="inline-flex items-center gap-1 rounded-xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] px-3 py-2 text-xs font-black text-[#D6452D] hover:bg-[#D6452D] hover:text-white transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      حذف
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
};
