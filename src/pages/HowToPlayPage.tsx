import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, Sparkles } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { HOW_TO_PLAY_GAMES } from '../data/siteContent';

export const HowToPlayPage: React.FC = () => {
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar variant="main" />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 pt-8">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-600 mb-6">
          <Link to="/" className="hover:text-[#1D4ED8]">
            الرئيسية
          </Link>
          <ChevronLeft className="h-3.5 w-3.5" />
          <span className="text-[#111318] font-black">دليل اللعب</span>
        </div>

        <div className="text-center max-w-2xl mx-auto">
          <span className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#111318] bg-[#10E2B0] px-3.5 py-1 text-xs font-black text-[#111318]">
            <Sparkles className="h-3.5 w-3.5" />
            دليل اللعب السريع
          </span>
          <h1 className="mt-3 font-display text-3xl sm:text-5xl font-black text-[#111318]">
            كيف تلعب في <span className="text-[#FF4B2B]">من أول؟</span>
          </h1>
          <p className="mt-3 text-sm font-medium text-slate-600">
            ثلاث خطوات واضحة تفصلكم عن أجواء التحدي — اختر اللعبة أدناه وتعرّف على قوانينها بثوانٍ.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            {HOW_TO_PLAY_GAMES.map((game) => (
              <button
                key={game.id}
                type="button"
                onClick={() => {
                  document.getElementById(game.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="btn-ghost-arena interactive-pill rounded-xl px-4 py-2 text-xs sm:text-sm font-black"
              >
                {game.title}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-12 space-y-10">
          {HOW_TO_PLAY_GAMES.map((game) => (
            <section
              key={game.id}
              id={game.id}
              className="scroll-mt-24 rounded-3xl poster-card p-6 sm:p-8"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b-2 border-[#111318]/15">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="how-accent-pill rounded-lg border-2 border-[#111318] px-2.5 py-0.5 text-xs font-black text-[#111318]"
                      style={{ backgroundColor: game.accent }}
                    >
                      {game.badge}
                    </span>
                    <span className="text-xs font-bold text-slate-600">{game.cost}</span>
                  </div>
                  <h2 className="mt-2.5 font-display text-2xl sm:text-3xl font-black text-[#111318]">
                    {game.title}
                  </h2>
                </div>

                <Link
                  to={game.playPath}
                  className="btn-mint inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs sm:text-sm font-black self-start sm:self-auto"
                >
                  <span>ابدأ اللعب الآن</span>
                  <ArrowLeft className="h-4 w-4" />
                </Link>
              </div>

              <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-5">
                {game.steps.map((step) => (
                  <div
                    key={step.num}
                    className="rounded-2xl border-2 border-[#111318] bg-[#FAF6EE] p-5 flex flex-col justify-between"
                  >
                    <div>
                      <div
                        className="how-accent-pill inline-flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#111318] text-sm font-black text-[#111318]"
                        style={{ backgroundColor: game.accent }}
                      >
                        {step.num}
                      </div>
                      <h3 className="mt-4 text-base font-black text-[#111318]">{step.title}</h3>
                      <p className="mt-2 text-xs sm:text-sm font-medium leading-relaxed text-slate-700">
                        {step.desc}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </main>

      <Footer />
    </div>
  );
};
