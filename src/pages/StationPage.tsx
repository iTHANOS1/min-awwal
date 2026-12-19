import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  User,
  Radio,
  Sparkles,
  Wand2,
  ArrowLeft,
  Camera,
  Flame,
  Eye,
  X,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import {
  QABoardArt,
  LettersHexArt,
  MafiaCardArt,
  BoxOfLiesArt,
  OutsiderArt,
  BombRaceArt,
  SpectrumScaleArt,
  WhoAmIArt,
  CodeRadarArt,
} from '../components/GameCardArt';
import { CatalogCoverArt } from '../components/CatalogCoverArt';
import { ALL_CATALOGS, TOTAL_REAL_QUESTIONS, type MinAwwalCatalog } from '../data/catalogs';
import { useApp } from '../context/AppContext';

const FEATURED_NEW_IDS = ['anime-one-piece', 'anime-naruto', 'anime-aot', 'anime-demon-slayer'];

export const StationPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, playTone } = useApp();
  const [quickSearch, setQuickSearch] = useState('');
  const [previewCat, setPreviewCat] = useState<MinAwwalCatalog | null>(null);
  const [tappedId, setTappedId] = useState<string | null>(null);

  const featuredNewCatalogs = FEATURED_NEW_IDS.map((id) =>
    ALL_CATALOGS.find((c) => c.id === id)
  ).filter((c): c is NonNullable<typeof c> => Boolean(c));

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    playTone('click');
    const q = quickSearch.trim();
    navigate(q ? `/catalogs?q=${encodeURIComponent(q)}` : '/catalogs');
  };

  const openPreview = (cat: MinAwwalCatalog) => {
    playTone('click');
    setTappedId(cat.id);
    setTimeout(() => setTappedId(null), 260);
    setPreviewCat(cat);
  };

  const games = [
    {
      id: 'qa',
      title: 'تحدّي اللوحة',
      subtitle: '٢٠٠ سهل · ٤٠٠ متوسط · ٦٠٠ صعب',
      cost: 'جولتان',
      desc: `اختر ٦ كتالوجات مصوّرة من أصل ${ALL_CATALOGS.length} وتحدَّ ببطاقات القوة ×٢ والتلميح والتبديل بدون أي تكرار.`,
      to: '/games/qa/play',
      btnClass: 'btn-lavender',
      art: <QABoardArt />,
    },
    {
      id: 'letters',
      title: 'خلية الحروف (ملتي بلاير 🌐)',
      subtitle: 'ملتي بلاير عبر الرابط · ٥×٥ · جرس سرعة ⚡',
      cost: 'جولة واحدة',
      desc: 'غرفة جماعية أونلاين عبر الرابط مع جرس سرعة على كل جهاز، حدود سداسية متشابكة وخليتان ذهبيتان.',
      to: '/games/letters/play',
      btnClass: 'btn-coral',
      art: <LettersHexArt />,
    },
    {
      id: 'mafia',
      title: 'ليلة الشك (المافيا 🌐)',
      subtitle: 'ملتي بلاير عبر الرابط · ٤–١٦ لاعب · ٨ أدوار',
      cost: 'جولة للمضيف',
      desc: 'ادعُ أصدقاءك بالرابط ليستلم كل لاعب دوره السري المشفّر على جواله مع تصويت حي وأحداث صباحية.',
      to: '/games/mafia/play',
      btnClass: 'btn-mint',
      art: <MafiaCardArt />,
    },
    {
      id: 'lies',
      title: 'صندوق الأكاذيب (جديد 🔥)',
      subtitle: 'تأليف أكاذيب ذكية · ٢–١٠ لاعبين · بدون هوست منفصل',
      cost: 'مجاني بالغرف',
      desc: 'تظهر حقيقة صادمة ينقصها فراغ — اكتب كذبة مقنعة لتخدع بها أصحابك وتجمع النقاط، الكل يلعب من جواله!',
      to: '/games/lies/play',
      btnClass: 'btn-coral',
      art: <BoxOfLiesArt />,
    },
    {
      id: 'outsider',
      title: 'من برا السالفة؟ (جديد 🔥)',
      subtitle: '١٠ تصنيفات · تشفير E2EE 🔐 · ٣–١٢ لاعب',
      cost: 'مجاني بالغرف',
      desc: 'الكل يستلم نفس الكلمة السرية عدا واحد «برا السالفة»! ناقشوا وصوّتوا، وإذا انكشف يملك فرصة خطف الفوز.',
      to: '/games/outsider/play',
      btnClass: 'btn-mint',
      art: <OutsiderArt />,
    },
    {
      id: 'bomb',
      title: 'سباق القنبلة (جديد 🔥)',
      subtitle: 'فتيل سري مشتعل · بطاقات تخريب 🔄 · ٢–١٢ لاعب',
      cost: 'مجاني بالغرف',
      desc: 'اكتب كلمة توافق الشرط ومرّر القنبلة قبل ما تنفجر في يدك! مع بطاقة عكس الاتجاه وتغيير التحدي.',
      to: '/games/bomb/play',
      btnClass: 'btn-lavender',
      art: <BombRaceArt />,
    },
    {
      id: 'scale',
      title: 'مقياس الطيف 🎯 (جديد ⚡)',
      subtitle: 'حدس وتخمين بين طرفين · هدف سري 🔐 · ٢–١٢ لاعب',
      cost: 'مجاني بالغرف',
      desc: 'الدليل يرى النسبة السرية ويعطي تلميحاً ذكياً، والبقية يضبطون إبرة المقياس نحو أقرب موقع للفوز!',
      to: '/games/scale/play',
      btnClass: 'btn-mint',
      art: <SpectrumScaleArt />,
    },
    {
      id: 'whoami',
      title: 'مين أنا؟ 🪪 (جديد ⚡)',
      subtitle: 'بطاقة جبهة مشفّرة E2EE 🔐 · ٧ تصنيفات · ٢–١٢ لاعب',
      cost: 'مجاني بالغرف',
      desc: 'الكل يرى بطاقتك على جبهتك إلا أنت! اسأل نعم أو لا، التقط التلميحات، وخمّن هويتك من ٦ خيارات!',
      to: '/games/whoami/play',
      btnClass: 'btn-coral',
      art: <WhoAmIArt />,
    },
    {
      id: 'radar',
      title: 'رادار الشفرة 🛰️ (جديد ⚡)',
      subtitle: '١٦ كلمة · فريقين أو مهمة تعاونية · ٣–١٢ لاعب',
      cost: 'مجاني بالغرف',
      desc: 'خريطة سرية للقائد لربط الكلمات بشفرة من كلمة واحدة، مع تفادي القنبلة 💣 وألغام الخصم!',
      to: '/games/radar/play',
      btnClass: 'btn-lavender',
      art: <CodeRadarArt />,
    },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar variant="main" />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-7 pt-6">
        {/* Top Greeting + Quick Search + Account Bar (Design 4 Signature) */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
          <div>
            <div className="text-xs font-black text-[#5B21B6] dark:text-[#C4B5FD]">
              ✦ منصة السهرات والتحدّي الجماعي — {ALL_CATALOGS.length} كتالوجاً ·{' '}
              {TOTAL_REAL_QUESTIONS.toLocaleString('ar-SA')} سؤال متوازن وممتع
            </div>
            <h1 className="mt-0.5 font-display text-2xl sm:text-3xl font-black text-[#1A1526]">
              مرحباً بك في ساحة <span className="text-[#5B21B6] dark:text-[#C4B5FD]">من أول</span>
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            <form onSubmit={handleQuickSearch} className="relative flex-1 md:w-64">
              <Search className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#554A6B] dark:text-[#A99EC4]" />
              <input
                type="text"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder={`ابحث ضمن ${ALL_CATALOGS.length} كتالوجاً...`}
                className="w-full rounded-xl border-2 border-[#1E1730] bg-[#EDE8F5] pr-9 pl-3 py-2 text-xs font-bold text-[#1A1526] placeholder:text-[#554A6B] shadow-[3px_3px_0px_#1E1730] focus:outline-none focus:ring-2 focus:ring-[#7C3AED] transition"
              />
            </form>
            <Link
              to={user ? '/mygames' : '/login'}
              onClick={() => playTone('click')}
              className="btn-ink interactive-pill shrink-0 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black"
            >
              <User className="h-3.5 w-3.5 text-[#C4B5FD]" />
              <span>{user ? user.name : 'حسابي'}</span>
            </Link>
          </div>
        </div>

        {/* Rich Plum-Emerald Hero Stage */}
        <section className="arena-hero-stage arena-mesh rounded-3xl p-6 sm:p-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#C4B5FD] border-[1.5px] border-[#0E0B17] px-3 py-1 text-xs font-black text-[#1B162A]">
                <Flame className="h-3.5 w-3.5 text-[#D6452D]" />
                {ALL_CATALOGS.length} كتالوجاً بأسئلة سهلة ومتوسطة وصعبة
              </span>
              <h2 className="mt-3 font-display text-3xl sm:text-4xl font-black text-[#F3EFFA]">
                جاهز تكسر رقم الجلسة الليلة؟
              </h2>
              <p className="mt-1.5 max-w-xl text-xs sm:text-sm font-semibold text-[#D6CEE8]">
                درجات لونية هادئة بدون بياض ساطع — مريحة للعين في اللعب الطويل مع تنقّل جانبي سريع وأسئلة لا تتكرر أبداً.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                to="/games/qa/play"
                onClick={() => playTone('click')}
                className="btn-mint-bright interactive-pill inline-flex items-center gap-2 rounded-xl px-5 py-3 text-xs sm:text-sm font-black"
              >
                <span>ابدأ جولة جديدة</span>
                <ArrowLeft className="h-4 w-4" />
              </Link>
              <Link
                to="/catalogs?filter=photos"
                onClick={() => playTone('click')}
                className="btn-ghost-arena interactive-pill inline-flex items-center gap-2 rounded-xl px-4 py-3 text-xs sm:text-sm font-black"
              >
                <Camera className="h-4 w-4 text-[#5B21B6] dark:text-[#C4B5FD]" />
                <span>تحدّي الصور</span>
              </Link>
            </div>
          </div>
        </section>

        {/* 3 Core Games */}
        <section className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-5">
          {games.map((g) => (
            <article
              key={g.id}
              className="group interactive-card flex flex-col overflow-hidden rounded-3xl poster-card"
            >
              <div className="card-sheen">{g.art}</div>
              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <div className="text-[11px] font-extrabold text-[#554A6B] dark:text-[#A99EC4]">
                    {g.subtitle}
                  </div>
                  <h3 className="mt-1 font-display text-xl sm:text-2xl font-black text-[#1A1526] group-hover:text-[#5B21B6] dark:group-hover:text-[#C4B5FD]">
                    {g.title}
                  </h3>
                  <p className="mt-1.5 text-xs sm:text-[13px] font-semibold leading-relaxed text-[#3E3552] dark:text-[#C4BBD6]">
                    {g.desc}
                  </p>
                </div>

                <div className="mt-4 pt-3.5 border-t border-[#1E1730]/15 dark:border-white/10 flex items-center justify-between gap-3">
                  <span className="text-xs font-black text-[#5B21B6] dark:text-[#C4B5FD]">
                    {g.cost}
                  </span>
                  <Link
                    to={g.to}
                    onClick={() => playTone('click')}
                    className={`${g.btnClass} interactive-pill inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black`}
                  >
                    <span>العب</span>
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </section>

        {/* Latest Added Real-Photo Catalogs Strip (Interactive Preview!) */}
        <section className="mt-7">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-lg sm:text-xl font-black text-[#1A1526] flex items-center gap-2">
              <Flame className="h-5 w-5 text-[#D6452D]" />
              أحدث الكتالوجات المنفصلة (بالصور الاحترافية)
            </h2>
            <Link
              to="/catalogs"
              onClick={() => playTone('click')}
              className="interactive-pill inline-flex items-center gap-1 text-xs font-black text-[#5B21B6] dark:text-[#C4B5FD] hover:underline"
            >
              <span>عرض الكل ({ALL_CATALOGS.length})</span>
              <ArrowLeft className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {featuredNewCatalogs.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => openPreview(cat)}
                className={`group interactive-card card-sheen relative h-36 overflow-hidden rounded-2xl border-2 border-[#1E1730] bg-[#1B162A] shadow-[4px_4px_0px_#1E1730] text-right ${
                  tappedId === cat.id ? 'animate-tap-burst' : ''
                }`}
              >
                <CatalogCoverArt
                  catalogId={cat.id}
                  accentFrom={cat.accentFrom}
                  accentTo={cat.accentTo}
                  title={cat.title}
                  className="h-full"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#120E1E]/95 via-[#120E1E]/35 to-transparent" />
                <span className="absolute top-2.5 right-2.5 z-10 rounded-lg border border-[#0E0B17] bg-[#7C3AED] px-2 py-0.5 text-[10px] font-black text-white">
                  جديد 🔥
                </span>
                <span className="absolute top-2.5 left-2.5 z-10 flex h-7 w-7 items-center justify-center rounded-lg border border-white/25 bg-black/55 text-white opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                  <Eye className="h-3.5 w-3.5" />
                </span>
                <div className="absolute bottom-2.5 inset-x-3 z-10 text-right">
                  <div className="font-display text-sm font-black text-[#F3EFFA] line-clamp-1 group-hover:text-[#7CE3C6] transition">
                    {cat.title}
                  </div>
                  <div className="text-[10px] font-bold text-[#D6CEE8]">
                    {cat.collection} · {cat.questions.length} سؤال صعب
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Supporting Portals */}
        <section className="mt-7 grid grid-cols-1 md:grid-cols-3 gap-4">
          <Link
            to="/chat-play"
            onClick={() => playTone('click')}
            className="group interactive-card rounded-2xl poster-card p-5 flex items-center gap-4"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-[#1E1730] bg-[#D6452D] text-white group-hover:scale-105 transition-transform">
              <Radio className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-black text-[#1A1526] group-hover:text-[#D6452D] transition">
                ساحة البث المباشر
              </h3>
              <p className="mt-0.5 text-xs font-semibold text-[#554A6B] dark:text-[#A99EC4]">
                اربط بثك على TikTok أو Twitch أو Kick وتحدَّ الشات مباشرة.
              </p>
            </div>
          </Link>

          <Link
            to="/studio"
            onClick={() => playTone('click')}
            className="group interactive-card rounded-2xl poster-card p-5 flex items-center gap-4"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-[#1E1730] bg-[#0D7C66] text-white group-hover:scale-105 transition-transform">
              <Wand2 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-black text-[#1A1526] group-hover:text-[#0D7C66] transition">
                مصنع الأسئلة
              </h3>
              <p className="mt-0.5 text-xs font-semibold text-[#554A6B] dark:text-[#A99EC4]">
                أضف أسئلتك الخاصة ونكت الشلة لتظهر مباشرة في الكتالوجات.
              </p>
            </div>
          </Link>

          <Link
            to="/topup"
            onClick={() => playTone('click')}
            className="group interactive-card rounded-2xl poster-card p-5 flex items-center gap-4"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-[#1E1730] bg-[#5B21B6] text-white group-hover:scale-105 transition-transform">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-black text-[#1A1526] group-hover:text-[#5B21B6] transition">
                بطاقات الجولات
              </h3>
              <p className="mt-0.5 text-xs font-semibold text-[#554A6B] dark:text-[#A99EC4]">
                باقات مرنة تبدأ من ١٢ ريال وتعمل مع جميع ألعاب المنصة.
              </p>
            </div>
          </Link>
        </section>
      </main>

      <Footer />

      {previewCat && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D0918]/75 p-4 backdrop-blur-sm animate-backdrop-in"
          onClick={() => setPreviewCat(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-3xl border-2 border-[#1E1730] dark:border-[#7C3AED] bg-[#EDE8F5] dark:bg-[#1B162A] shadow-[8px_8px_0px_#7C3AED] animate-pop-in"
          >
            <div className="relative h-48 w-full overflow-hidden border-b-[1.5px] border-[#1E1730]">
              <CatalogCoverArt
                catalogId={previewCat.id}
                accentFrom={previewCat.accentFrom}
                accentTo={previewCat.accentTo}
                title={previewCat.title}
                className="h-full w-full"
              />
              <button
                type="button"
                onClick={() => setPreviewCat(null)}
                className="badge-surface interactive-pill absolute top-3 left-3 flex h-9 w-9 items-center justify-center rounded-xl border-[1.5px]"
                aria-label="إغلاق"
              >
                <X className="h-4 w-4" />
              </button>
              <div className="absolute bottom-3 right-4 left-4">
                <span className="badge-photo inline-block rounded-lg border px-2.5 py-0.5 text-[10px] font-black">
                  {previewCat.collection} · {previewCat.questions.length} سؤال غير متكرر
                </span>
                <h3 className="mt-1 font-display text-2xl font-black text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]">
                  {previewCat.title}
                </h3>
              </div>
            </div>

            <div className="p-5">
              <div className="space-y-2.5">
                <div className="text-xs font-black text-slate-600">نماذج أسئلة من هذا الكتالوج:</div>
                {previewCat.questions.slice(0, 3).map((q) => (
                  <div
                    key={q.id}
                    className="rounded-xl border border-[#1E1730]/15 dark:border-[#4C3D70] bg-[#E3DCF0] dark:bg-[#251E38] p-3"
                  >
                    <div className="flex items-center justify-between text-[10px] font-black text-[#0D7C66] dark:text-[#6EE7B7]">
                      <span>سؤال بـ {q.points} نقطة</span>
                      <span className="text-slate-500">تحدّي محترفين</span>
                    </div>
                    <p className="mt-1 text-xs sm:text-sm font-extrabold text-[#1A1526]">
                      {q.question}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-5 flex gap-2.5">
                <Link
                  to={`/games/qa/play?catalog=${previewCat.id}`}
                  onClick={() => {
                    playTone('correct');
                    setPreviewCat(null);
                  }}
                  className="btn-lavender interactive-pill flex-1 rounded-xl py-2.5 text-center text-xs font-black"
                >
                  العب به في سؤال وجواب
                </Link>
                <Link
                  to="/catalogs"
                  onClick={() => {
                    playTone('click');
                    setPreviewCat(null);
                  }}
                  className="btn-ghost-arena interactive-pill flex-1 rounded-xl py-2.5 text-center text-xs font-black"
                >
                  تصفح كل الكتالوجات
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
