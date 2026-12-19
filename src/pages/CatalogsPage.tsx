import React, { useState, useMemo, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Search, Check, ArrowLeft, Eye, Layers, Sparkles, X, Shuffle, Camera } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { CatalogCoverArt } from '../components/CatalogCoverArt';
import {
  ALL_CATALOGS,
  CATALOG_COLLECTIONS,
  TOTAL_REAL_QUESTIONS,
  countUnseenInCatalog,
  getAllExcludedQAIds,
  type CatalogCollection,
  type MinAwwalCatalog,
} from '../data/catalogs';
import { useApp } from '../context/AppContext';
import { loadTabState, saveTabState } from '../utils/tabSession';

export const CatalogsPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { seenQAIds, savedRounds, customQAQuestions, playTone, showToast } = useApp();

  // Read persisted tab state synchronously in lazy initializers so StrictMode remounts never overwrite it
  const initialTab = useMemo(() => loadTabState<any>('catalogs_state_v1'), []);

  const [search, setSearch] = useState(
    () => searchParams.get('q') ?? (typeof initialTab?.search === 'string' ? initialTab.search : '')
  );
  const [collection, setCollection] = useState<'الكل' | 'بالصور' | CatalogCollection>(() =>
    searchParams.get('filter') === 'photos'
      ? 'بالصور'
      : initialTab?.collection || 'الكل'
  );
  const [difficulty, setDifficulty] = useState<'الكل' | MinAwwalCatalog['difficulty']>(
    () => initialTab?.difficulty || 'الكل'
  );
  const [pickedIds, setPickedIds] = useState<string[]>(() =>
    Array.isArray(initialTab?.pickedIds) ? initialTab.pickedIds : []
  );
  const [previewCat, setPreviewCat] = useState<MinAwwalCatalog | null>(null);
  const [burstId, setBurstId] = useState<string | null>(null);

  useEffect(() => {
    saveTabState('catalogs_state_v1', {
      pickedIds,
      search,
      collection,
      difficulty,
    });
  }, [pickedIds, search, collection, difficulty]);

  const excludedQAIds = useMemo(
    () => getAllExcludedQAIds(seenQAIds, savedRounds),
    [seenQAIds, savedRounds]
  );

  const photoCatalogsCount = useMemo(
    () => ALL_CATALOGS.filter((c) => c.hasPhotoQuestions).length,
    []
  );

  const filtered = useMemo(() => {
    return ALL_CATALOGS.filter((cat) => {
      if (collection === 'بالصور') {
        if (!cat.hasPhotoQuestions) return false;
      } else if (collection !== 'الكل' && cat.collection !== collection) {
        return false;
      }
      if (difficulty !== 'الكل' && cat.difficulty !== difficulty) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (
          !cat.title.toLowerCase().includes(q) &&
          !cat.tagline.toLowerCase().includes(q) &&
          !cat.collection.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [search, collection, difficulty]);

  const togglePick = (id: string) => {
    setBurstId(id);
    setTimeout(() => setBurstId(null), 280);
    setPickedIds((prev) => {
      if (prev.includes(id)) {
        playTone('click');
        return prev.filter((x) => x !== id);
      }
      if (prev.length >= 6) {
        playTone('wrong');
        showToast('اكتمل اختيار ٦ كتالوجات! اضغط «ابدأ اللعب بها» بالأسفل.', 'info');
        return prev;
      }
      playTone('correct');
      return [...prev, id];
    });
  };

  const launchPickedInQA = () => {
    if (pickedIds.length === 0) return;
    playTone('correct');
    navigate(`/games/qa/play?catalogs=${pickedIds.join(',')}`);
  };

  const launchPickedInLettersMP = () => {
    if (pickedIds.length === 0) return;
    playTone('correct');
    navigate(`/games/letters/play?catalogs=${pickedIds.join(',')}&mode=online`);
  };

  const pickRandomSix = () => {
    playTone('buzzer');
    const rand = [...ALL_CATALOGS].sort(() => Math.random() - 0.5).slice(0, 6).map((c) => c.id);
    setPickedIds(rand);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar variant="main" />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 pt-8 pb-28">
        <section className="rounded-3xl poster-card p-6 sm:p-8 mb-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div>
              <span className="badge-mint inline-flex items-center gap-1.5 rounded-xl border-[1.5px] px-3 py-1 text-xs font-black">
                <Layers className="h-3.5 w-3.5" />
                مكتبة كتالوجات من أول بالصور الاحترافية
              </span>
              <h1 className="mt-3 font-display text-3xl sm:text-4xl font-black text-[#1A1526]">
                {ALL_CATALOGS.length} كتالوجاً أصلياً ·{' '}
                <span className="text-[#5B21B6] dark:text-[#C4B5FD]">
                  {(TOTAL_REAL_QUESTIONS + customQAQuestions.length).toLocaleString('ar-SA')} سؤالاً فريداً بدون تكرار
                </span>
              </h1>
              <p className="mt-1.5 text-sm font-medium text-slate-600 max-w-2xl">
                بما في ذلك قسم «أنمي ومانجا» الضخم بـ ٩ كتالوجات منفصلة (ون بيس، ناروتو، هجوم العمالقة، دراغون بول، القناص، قاتل الشياطين، جوجوتسو، كونان ومذكرة الموت) بالإضافة لـ {photoCatalogsCount} كتالوجاً بالصور وكتالوجات الألعاب المنفصلة!
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {pickedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    playTone('click');
                    setPickedIds([]);
                    showToast('تم إلغاء تحديد جميع الكتالوجات.', 'info');
                  }}
                  className="btn-coral interactive-pill inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-black animate-pill-pop"
                >
                  <X className="h-4 w-4" />
                  <span>إلغاء تحديد الكل ({pickedIds.length})</span>
                </button>
              )}
              <button
                type="button"
                onClick={pickRandomSix}
                className="btn-ghost-arena interactive-pill inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black"
              >
                <Shuffle className="h-4 w-4 text-[#0D7C66] dark:text-[#6EE7B7]" />
                قرعة ٦ كتالوجات
              </button>
              <Link
                to="/studio"
                onClick={() => playTone('click')}
                className="btn-lavender interactive-pill inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black"
              >
                <Sparkles className="h-4 w-4" />
                أضف أسئلتك الخاصة
              </Link>
            </div>
          </div>

          <div className="mt-6 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`ابحث ضمن ${ALL_CATALOGS.length} كتالوجاً (ماينكرافت، فورتنايت، ببجي، صور، قبائل، الأندلس...)`}
                className="w-full rounded-xl border-[1.5px] border-[#1E1730] bg-[#E3DCF0] pr-10 pl-4 py-3 text-sm font-bold text-[#1A1526] placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#7C3AED] transition"
              />
            </div>

            <div className="flex items-center gap-1 rounded-xl border-[1.5px] border-[#1E1730] bg-[#E3DCF0] dark:bg-[#241D38] p-1">
              {(['الكل', 'ممتع للجميع', 'متوسط', 'تحدّي محترفين'] as const).map((diff) => (
                <button
                  key={diff}
                  type="button"
                  onClick={() => {
                    playTone('click');
                    setDifficulty(diff);
                  }}
                  className={`interactive-pill rounded-lg px-3 py-2 text-xs font-black transition ${
                    difficulty === diff
                      ? 'bg-[#5B21B6] text-white shadow-[2px_2px_0px_#151B26]'
                      : 'text-[#1A1526] dark:text-[#C4BBD6] hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  {diff}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => {
                playTone('click');
                setCollection('الكل');
              }}
              className={`interactive-pill shrink-0 rounded-xl border-[1.5px] border-[#1E1730] px-3.5 py-2 text-xs font-black transition ${
                collection === 'الكل'
                  ? 'bg-[#5B21B6] text-white shadow-[2px_2px_0px_#1E1730]'
                  : 'bg-[#E3DCF0] dark:bg-[#241D38] text-[#1A1526] dark:text-[#F3EFFA] hover:bg-[#DDD6FE] dark:hover:bg-[#31284B]'
              }`}
            >
              الكل ({ALL_CATALOGS.length})
            </button>
            <button
              type="button"
              onClick={() => {
                playTone('click');
                setCollection('بالصور');
              }}
              className={`interactive-pill shrink-0 inline-flex items-center gap-1.5 rounded-xl border-[1.5px] border-[#1E1730] px-3.5 py-2 text-xs font-black transition ${
                collection === 'بالصور'
                  ? 'bg-[#0D7C66] text-white shadow-[2px_2px_0px_#1E1730]'
                  : 'badge-mint hover:opacity-90'
              }`}
            >
              <Camera className="h-3.5 w-3.5" />
              أسئلة بالصور فقط ({photoCatalogsCount})
            </button>
            {CATALOG_COLLECTIONS.map((col) => {
              const cnt = ALL_CATALOGS.filter((c) => c.collection === col).length;
              return (
                <button
                  key={col}
                  type="button"
                  onClick={() => {
                    playTone('click');
                    setCollection(col);
                  }}
                  className={`interactive-pill shrink-0 rounded-xl border-[1.5px] border-[#1E1730] px-3.5 py-2 text-xs font-extrabold transition ${
                    collection === col
                      ? 'bg-[#D6452D] text-white shadow-[2px_2px_0px_#1E1730]'
                      : 'bg-[#E3DCF0] dark:bg-[#241D38] text-[#1A1526] dark:text-[#F3EFFA] hover:bg-[#DDD6FE] dark:hover:bg-[#31284B]'
                  }`}
                >
                  {col} ({cnt})
                </button>
              );
            })}
          </div>
        </section>

        <div className="mb-4 flex items-center justify-between text-xs font-bold text-slate-600">
          <span>
            عرض <strong className="text-[#1A1526]">{filtered.length}</strong> كتالوج من أصل{' '}
            {ALL_CATALOGS.length}
          </span>
          {pickedIds.length > 0 && (
            <span className="badge-mint animate-pill-pop rounded-lg border px-2.5 py-0.5 font-black">
              تم اختيار {pickedIds.length} / ٦ للجلسة
            </span>
          )}
        </div>

        {/* 63 Interactive Real-Photo Poster Cards Grid */}
        <div
          key={`${collection}-${difficulty}`}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5"
        >
          {filtered.map((cat, idx) => {
            const selected = pickedIds.includes(cat.id);
            const customForCat = customQAQuestions.filter((q) => q.catalogId === cat.id);
            const unseen =
              countUnseenInCatalog(cat, excludedQAIds) +
              customForCat.filter((q) => !excludedQAIds.has(q.id)).length;
            const photoQCount =
              cat.questions.filter((q) => Boolean(q.imageUrl)).length +
              customForCat.filter((q) => Boolean(q.imageUrl)).length;

            return (
              <article
                key={cat.id}
                style={{ animationDelay: `${Math.min(idx * 22, 220)}ms` }}
                className={`group interactive-card animate-stagger-up relative flex flex-col overflow-hidden rounded-2xl poster-card ${
                  selected ? 'selected-catalog-card' : ''
                } ${burstId === cat.id ? 'animate-tap-burst' : ''}`}
              >
                <div
                  onClick={() => {
                    playTone('click');
                    setPreviewCat(cat);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => e.key === 'Enter' && setPreviewCat(cat)}
                  className="card-sheen relative border-b-[1.5px] border-[#1E1730] cursor-pointer"
                >
                  <CatalogCoverArt
                    catalogId={cat.id}
                    accentFrom={cat.accentFrom}
                    accentTo={cat.accentTo}
                    title={cat.title}
                    className="h-44"
                  />
                  <span className="badge-surface absolute top-2.5 right-2.5 z-10 rounded-lg border px-2.5 py-0.5 text-[10px] font-black">
                    {unseen} سؤال متاح
                  </span>
                  {selected && (
                    <span className="animate-pill-pop absolute bottom-2.5 left-2.5 z-10 inline-flex items-center gap-1 rounded-lg border border-[#0E0B17] bg-[#10D9A3] px-2.5 py-0.5 text-[10px] font-black text-[#0B1E1A] shadow-[2px_2px_0px_#0E0B17]">
                      <Check className="h-3 w-3 stroke-[3]" />
                      مختار
                    </span>
                  )}
                  {cat.hasPhotoQuestions ? (
                    <span className="badge-photo absolute top-2.5 left-2.5 z-10 inline-flex items-center gap-1 rounded-lg border px-2.5 py-0.5 text-[10px] font-black">
                      <Camera className="h-3 w-3" />
                      {photoQCount} بالصور
                    </span>
                  ) : cat.badgeText ? (
                    <span className="absolute top-2.5 left-2.5 z-10 rounded-lg border border-[#0E0B17] bg-[#7C3AED] px-2.5 py-0.5 text-[10px] font-black text-white shadow-[2px_2px_0px_#0E0B17]">
                      {cat.badgeText}
                    </span>
                  ) : null}
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                      <span>{cat.collection}</span>
                      <span>{cat.difficulty}</span>
                    </div>
                    <h2
                      onClick={() => {
                        playTone('click');
                        setPreviewCat(cat);
                      }}
                      className="mt-1 cursor-pointer font-display text-lg font-black text-[#1A1526] group-hover:text-[#5B21B6] dark:group-hover:text-[#C4B5FD] transition"
                    >
                      {cat.title}
                    </h2>
                    <p className="mt-0.5 text-xs font-medium text-slate-600 line-clamp-2">
                      {cat.tagline}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#1E1730]/10 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => togglePick(cat.id)}
                      className={`interactive-pill inline-flex items-center gap-1.5 rounded-xl border-[1.5px] border-[#1E1730] px-3.5 py-2 text-xs font-black transition ${
                        selected
                          ? 'bg-[#0D7C66] text-white shadow-[2px_2px_0px_#1E1730]'
                          : 'bg-[#E3DCF0] dark:bg-[#251E38] text-[#1A1526] dark:text-[#F3EFFA] hover:bg-[#C4EFE0] dark:hover:bg-[#133B34]'
                      }`}
                    >
                      <Check
                        className={`h-3.5 w-3.5 transition-transform ${
                          selected ? 'opacity-100 scale-110' : 'opacity-45'
                        }`}
                      />
                      <span>{selected ? 'تم الاختيار' : 'أضف للجلسة'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        playTone('click');
                        setPreviewCat(cat);
                      }}
                      className="interactive-pill inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-black text-[#D6452D] dark:text-[#FF826C] hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>معاينة</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </main>

      {pickedIds.length > 0 && (
        <div className="fixed bottom-0 inset-x-0 z-30 border-t-2 border-[#1E1730] dark:border-[#7C3AED] bg-[#EDE8F5] dark:bg-[#1B162A] shadow-[0_-6px_24px_rgba(15,10,30,0.22)] animate-stagger-up lg:pr-[256px]">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6 py-3.5">
            <div>
              <div className="text-sm font-black text-[#1A1526]">
                اخترت {pickedIds.length} من ٦ كتالوجات لجولتك
              </div>
              <div className="text-xs font-medium text-slate-600">
                سيتم تجهيزها فوراً في «تحدّي اللوحة (سؤال وجواب)» بأسئلة غير متكررة
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  playTone('click');
                  setPickedIds([]);
                }}
                className="btn-ghost-arena interactive-pill rounded-xl px-4 py-2.5 text-xs font-black"
              >
                مسح
              </button>
              <button
                type="button"
                onClick={launchPickedInLettersMP}
                className="btn-coral interactive-pill inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-black"
              >
                <span>خلية الحروف (ملتي بلاير) 🌐</span>
              </button>
              <button
                type="button"
                onClick={launchPickedInQA}
                className="btn-mint-bright interactive-pill inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-xs sm:text-sm font-black"
              >
                <span>ابدأ تحدّي اللوحة</span>
                <ArrowLeft className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {previewCat && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D0918]/75 p-4 backdrop-blur-sm animate-backdrop-in"
          onClick={() => setPreviewCat(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-3xl border-2 border-[#1E1730] dark:border-[#7C3AED] bg-[#EDE8F5] dark:bg-[#1B162A] shadow-[8px_8px_0px_#7C3AED] animate-pop-in"
          >
            <div className="relative border-b-[1.5px] border-[#1E1730]">
              <CatalogCoverArt
                catalogId={previewCat.id}
                accentFrom={previewCat.accentFrom}
                accentTo={previewCat.accentTo}
                title={previewCat.title}
                className="h-48"
              />
              <button
                type="button"
                onClick={() => setPreviewCat(null)}
                className="badge-surface interactive-pill absolute top-3 left-3 flex h-9 w-9 items-center justify-center rounded-xl border-[1.5px]"
                aria-label="إغلاق"
              >
                <X className="h-4 w-4" />
              </button>
              <div className="absolute bottom-3 right-4">
                <span className="badge-photo inline-block rounded-lg border px-2.5 py-0.5 text-[10px] font-black">
                  {previewCat.collection}
                </span>
                <h3 className="mt-1 font-display text-2xl font-black text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]">
                  {previewCat.title}
                </h3>
              </div>
            </div>

            <div className="p-5">
              <div className="text-xs font-black text-slate-600 mb-3">
                يحتوي هذا الكتالوج على {previewCat.questions.length} سؤالاً فريداً — نماذج منها:
              </div>
              <div className="space-y-2.5 max-h-60 overflow-y-auto">
                {previewCat.questions.slice(0, 6).map((q) => (
                  <div
                    key={q.id}
                    className="rounded-xl border border-[#1E1730]/15 dark:border-[#4C3D70] bg-[#E3DCF0] dark:bg-[#251E38] p-3"
                  >
                    <div className="flex items-center justify-between text-[10px] font-black text-[#0D7C66] dark:text-[#6EE7B7]">
                      <span>{q.points} نقطة</span>
                      {q.imageUrl && (
                        <span className="badge-photo inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px]">
                          <Camera className="h-2.5 w-2.5" />
                          سؤال بصورة
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-xs font-extrabold text-[#1A1526]">{q.question}</div>
                  </div>
                ))}
              </div>

              <div className="mt-5 flex gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    togglePick(previewCat.id);
                    setPreviewCat(null);
                  }}
                  className="btn-lavender interactive-pill flex-1 rounded-xl py-2.5 text-xs font-black"
                >
                  {pickedIds.includes(previewCat.id) ? 'إزالة من الاختيار' : 'إضافة لجولة سؤال وجواب'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
};
