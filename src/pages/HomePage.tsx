import React, { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpLeft,
  Sparkles,
  Radio,
  Shuffle,
  Layers,
  CheckCircle2,
  XCircle,
  Trophy,
  RotateCcw,
  Eye,
  X,
  Search,
  User,
  Camera,
  Flame,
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
import { PassPackageCard } from '../components/PassPackageCard';
import {
  ALL_CATALOGS,
  CATALOG_COLLECTIONS,
  TOTAL_REAL_QUESTIONS,
  DAILY_SPEED_QUIZ,
  type CatalogCollection,
  type MinAwwalCatalog,
} from '../data/catalogs';
import { PASS_PACKAGES, type PassPackage } from '../data/siteContent';
import { useApp } from '../context/AppContext';

const GAMES_SHOWCASE = [
  {
    id: 'qa',
    title: 'تحدّي اللوحة',
    subtitle: 'سؤال وجواب',
    players: '٢٠٠ سهل · ٤٠٠ متوسط · ٦٠٠ صعب',
    cost: 'جولتان للجلسة',
    btnClass: 'btn-lavender',
    description:
      'اختاروا ٦ كتالوجات من مكتبة ٧١ كتالوجاً بصور احترافية و١٬٢٧٨ سؤالاً متوازناً وممتعاً غير متكرر مع بطاقات القوة ×٢ والتلميح والتبديل.',
    path: '/games/qa/play',
    art: <QABoardArt />,
  },
  {
    id: 'letters',
    title: 'خلية الحروف',
    subtitle: 'سباق المسار · ملتي بلاير 🌐',
    players: 'ملتي بلاير أونلاين عبر الرابط 🌐 · ٥×٥ · جرس سرعة ⚡',
    cost: 'جولة واحدة للجلسة',
    btnClass: 'btn-coral',
    description:
      'حدود سداسية متشابكة، خليتان ذهبيتان، ولعب جماعي أونلاين عبر رابط الغرفة مع جرس سرعة حي على جوال كل لاعب!',
    path: '/games/letters/play',
    art: <LettersHexArt />,
  },
  {
    id: 'mafia',
    title: 'ليلة الشك',
    subtitle: 'المافيا · ملتي بلاير 🌐',
    players: 'ملتي بلاير أونلاين ٤–١٦ لاعباً 🌐 · ٨ أدوار',
    cost: 'جولة واحدة للمضيف',
    btnClass: 'btn-mint',
    description:
      'غرفة أونلاين عبر الرابط بأدوار مشفرة وسرية على جهاز كل لاعب مع تصويت حي و٨ أدوار تكتيكية و١٨ شخصية خليجية.',
    path: '/games/mafia/play',
    art: <MafiaCardArt />,
  },
  {
    id: 'lies',
    title: 'صندوق الأكاذيب 🎭',
    subtitle: 'تحدّي التضليل · جديد 🔥',
    players: 'ملتي بلاير ٢–١٠ لاعبين 🌐 · بدون هوست منفصل',
    cost: 'مجاني بالغرف',
    btnClass: 'btn-coral',
    description:
      'اكتب كذبة مقنعة تكمل حقيقة مدهشة لتخدع أصدقاءك وتكسب +٥٠٠ نقطة عن كل شخص يصدقك، و+١٠٠٠ لاكتشاف الحقيقة!',
    path: '/games/lies/play',
    art: <BoxOfLiesArt />,
  },
  {
    id: 'outsider',
    title: 'من برا السالفة؟ 🕵️‍♂️',
    subtitle: 'المندسّ السري · جديد 🔥',
    players: 'ملتي بلاير ٣–١٢ لاعباً 🌐 · تشفير E2EE 🔐',
    cost: 'مجاني بالغرف',
    btnClass: 'btn-mint',
    description:
      'الكل يعرف السالفة ما عدا المندسّ! استجوبوا بعض واكشفوه — ولو انكشف يملك فرصة خطف الفوز إذا خمّن الكلمة من ٦ خيارات.',
    path: '/games/outsider/play',
    art: <OutsiderArt />,
  },
  {
    id: 'bomb',
    title: 'سباق القنبلة 💣',
    subtitle: 'سرعة وتحدّي · جديد 🔥',
    players: 'ملتي بلاير ٢–١٢ لاعباً 🌐 · عكس الدور 🔄',
    cost: 'مجاني بالغرف',
    btnClass: 'btn-lavender',
    description:
      'فتيل سري مشتعل ينتقل بين شاشاتكم مع كل كلمة صحيحة! استخدم بطاقات عكس الاتجاه وتغيير التحدي قبل أن تنفجر القنبلة بيدك!',
    path: '/games/bomb/play',
    art: <BombRaceArt />,
  },
  {
    id: 'scale',
    title: 'مقياس الطيف 🎯',
    subtitle: 'حدس ومشاعر · جديد ⚡',
    players: 'ملتي بلاير ٢–١٢ لاعباً 🌐 · مؤشر سري 🔐',
    cost: 'مجاني بالغرف',
    btnClass: 'btn-mint',
    description:
      'يستلم الدليل موضعاً سرياً بين صفتين متضادتين ويكتب تلميحاً ذكياً — والبقية يحرّكون الإبرة على شاشاتهم لأقرب نقطة!',
    path: '/games/scale/play',
    art: <SpectrumScaleArt />,
  },
  {
    id: 'whoami',
    title: 'مين أنا؟ 🪪',
    subtitle: 'بطاقة جبهة سريّة · جديد ⚡',
    players: 'ملتي بلاير ٢–١٢ لاعباً 🌐 · تشفير E2EE 🔐',
    cost: 'مجاني بالغرف',
    btnClass: 'btn-coral',
    description:
      'بطاقة على جبهتك يراها كل أصحابك عداك تماماً! اسألهم نعم أو لا، التقط التلميحات، واخطف الفوز بتخمين هويتك من ٦ خيارات!',
    path: '/games/whoami/play',
    art: <WhoAmIArt />,
  },
  {
    id: 'radar',
    title: 'رادار الشفرة 🛰️',
    subtitle: 'شفرات وتحدّي فرق · جديد ⚡',
    players: 'فريقين أو تعاوني ٣–١٢ لاعباً 🌐 · مفتاح سري 🔐',
    cost: 'مجاني بالغرف',
    btnClass: 'btn-lavender',
    description:
      '١٦ كلمة عربية ومفتاح سري لقادة الفرق! اربط عدة كلمات بشفرة من كلمة واحدة وتفادَ القنبلة القاتلة، أو العبوا مهمة تعاونية!',
    path: '/games/radar/play',
    art: <CodeRadarArt />,
  },
];

const MOOD_PICKS: Record<string, { gameId: string; label: string; tip: string; path: string }> = {
  trivia: {
    gameId: 'qa',
    label: 'تحدّي معلومات',
    tip: 'تحدّي اللوحة (سؤال وجواب) — ٧١ كتالوجاً بصور احترافية (بينها ٩ كتالوجات أنمي) وبمستويات متوازنة (٢٠٠ سهل · ٤٠٠ متوسط · ٦٠٠ صعب)!',
    path: '/games/qa/play',
  },
  speed: {
    gameId: 'letters',
    label: 'سرعة وتخطيط',
    tip: 'خلية الحروف (سباق المسار) — اقفل المسار السداسي على الفريق الثاني واخطف حروفه بجرس السرعة!',
    path: '/games/letters/play',
  },
  social: {
    gameId: 'mafia',
    label: 'خداع وتحقيق',
    tip: 'ليلة الشك (المافيا) — ٤ إلى ١٦ لاعباً مع كشف أدوار سري و٨ أدوار وتصويت ناري!',
    path: '/games/mafia/play',
  },
  bluff: {
    gameId: 'lies',
    label: 'تأليف أكاذيب 🎭',
    tip: 'صندوق الأكاذيب — لعبة مبتكرة جديدة بدون مذيع منفصل: ألّف أكاذيب مضحكة تخدع بها أصحابك!',
    path: '/games/lies/play',
  },
  outsider: {
    gameId: 'outsider',
    label: 'كشف المندسّ 🕵️‍♂️',
    tip: 'من برا السالفة؟ — ١٠ تصنيفات سعودية وعالمية بتوزيع مشفّر وفرصة خطف الفوز الأخيرة!',
    path: '/games/outsider/play',
  },
  bomb: {
    gameId: 'bomb',
    label: 'قنبلة وسرعة 💣',
    tip: 'سباق القنبلة — فكّر بسرعة ومرّر القنبلة بكلمات متجددة وبطاقات عكس الدور!',
    path: '/games/bomb/play',
  },
  scale: {
    gameId: 'scale',
    label: 'حدس ومقياس 🎯',
    tip: 'مقياس الطيف — اقرأ عقول أصحابك من تلميح واحد واضبط المؤشر نحو الهدف السري!',
    path: '/games/scale/play',
  },
  whoami: {
    gameId: 'whoami',
    label: 'بطاقة جبهة 🪪',
    tip: 'مين أنا؟ — كل لاعب يرى بطاقات الجميع عدا بطاقته، مع أزرار نعم/لا وتخمين ذكي!',
    path: '/games/whoami/play',
  },
  radar: {
    gameId: 'radar',
    label: 'شفرات وتعاون 🛰️',
    tip: 'رادار الشفرة — فكّك الكلمات الـ ١٦ بتلميحات القائد السرية في وضع الفريقين أو المهمة التعاونية!',
    path: '/games/radar/play',
  },
  stream: {
    gameId: 'chat',
    label: 'بث مباشر',
    tip: 'ساحة البث المباشر — العب ضد شات TikTok أو Twitch أو Kick بالتقاط فوري!',
    path: '/chat-play',
  },
};

const FEATURED_NEW_IDS = ['anime-one-piece', 'anime-naruto', 'anime-aot', 'anime-demon-slayer'];

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const { user, playTone } = useApp();

  const [quickSearch, setQuickSearch] = useState('');
  const [selectedMood, setSelectedMood] = useState<string | null>(null);
  const [spinning, setSpinning] = useState(false);

  const [activeCollection, setActiveCollection] = useState<'الكل' | CatalogCollection>('الكل');
  const [previewCatalog, setPreviewCatalog] = useState<MinAwwalCatalog | null>(null);
  const [tappedId, setTappedId] = useState<string | null>(null);

  const [quizIdx, setQuizIdx] = useState(0);
  const [quizChoice, setQuizChoice] = useState<number | null>(null);
  const [quizScore, setQuizScore] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);

  const featuredNewCatalogs = useMemo(
    () =>
      FEATURED_NEW_IDS.map((id) => ALL_CATALOGS.find((c) => c.id === id)).filter(
        (c): c is MinAwwalCatalog => Boolean(c)
      ),
    []
  );

  const visibleCatalogs = useMemo(() => {
    const list =
      activeCollection === 'الكل'
        ? ALL_CATALOGS
        : ALL_CATALOGS.filter((c) => c.collection === activeCollection);
    return list.slice(0, 12);
  }, [activeCollection]);

  const handleQuickSearch = (e: React.FormEvent) => {
    e.preventDefault();
    playTone('click');
    const q = quickSearch.trim();
    navigate(q ? `/catalogs?q=${encodeURIComponent(q)}` : '/catalogs');
  };

  const openCatalogPreview = (cat: MinAwwalCatalog) => {
    playTone('click');
    setTappedId(cat.id);
    setTimeout(() => setTappedId(null), 260);
    setPreviewCatalog(cat);
  };

  const handleRandomMood = () => {
    playTone('buzzer');
    setSpinning(true);
    const keys = Object.keys(MOOD_PICKS);
    let i = 0;
    const iv = setInterval(() => {
      setSelectedMood(keys[i % keys.length]);
      i++;
      if (i >= 7) {
        clearInterval(iv);
        setSelectedMood(keys[Math.floor(Math.random() * keys.length)]);
        setSpinning(false);
        playTone('correct');
      }
    }, 90);
  };

  const handleQuizPick = (optIdx: number) => {
    if (quizChoice !== null) return;
    setQuizChoice(optIdx);
    const correct = optIdx === DAILY_SPEED_QUIZ[quizIdx].correctIndex;
    if (correct) {
      playTone('correct');
      setQuizScore((s) => s + 1);
    } else {
      playTone('wrong');
    }
  };

  const nextQuizQuestion = () => {
    playTone('click');
    if (quizIdx + 1 < DAILY_SPEED_QUIZ.length) {
      setQuizIdx((i) => i + 1);
      setQuizChoice(null);
    } else {
      setQuizFinished(true);
      playTone('win');
    }
  };

  const resetQuiz = () => {
    playTone('click');
    setQuizIdx(0);
    setQuizChoice(null);
    setQuizScore(0);
    setQuizFinished(false);
  };

  const handleSelectPackage = (pkg: PassPackage) => {
    playTone('click');
    navigate(`/topup?packageId=${pkg.id}`);
  };

  const currentQuiz = DAILY_SPEED_QUIZ[quizIdx];

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar variant="main" />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-7 pt-6">
        {/* ================= 0. DESIGN 4 TOP GREETING + QUICK SEARCH + ACCOUNT BAR ================= */}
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

        {/* ================= 1. DESIGN 4 DEEP PLUM-EMERALD HERO STAGE ================= */}
        <section className="arena-hero-stage arena-mesh rounded-3xl p-6 sm:p-8 lg:p-9">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-3 text-right">
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#C4B5FD] border-[1.5px] border-[#0E0B17] px-3 py-1 text-xs font-black text-[#1B162A]">
                <Flame className="h-3.5 w-3.5 text-[#D6452D]" />
                <span>
                  {ALL_CATALOGS.length} كتالوجاً (بينها ٩ أنميات) ·{' '}
                  {TOTAL_REAL_QUESTIONS.toLocaleString('ar-SA')} سؤال سهل ومتوسط وصعب
                </span>
              </span>

              <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-black leading-tight text-[#F3EFFA]">
                جاهز تكسر رقم الجلسة الليلة؟
              </h2>

              <p className="max-w-xl text-xs sm:text-sm font-semibold leading-relaxed text-[#D6CEE8]">
                درجات لونية هادئة بدون بياض ساطع — مريحة للعين في اللعب الطويل على التلفزيون أو الجوال،
                مع تنقّل جانبي سريع و٩ ألعاب جماعية (بينها ٦ ألعاب مبتكرة جديدة!) وتحدّي الصور!
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                to="/games/qa/play"
                onClick={() => playTone('click')}
                className="btn-mint-bright interactive-pill inline-flex items-center gap-2 rounded-xl px-5 py-3.5 text-xs sm:text-sm font-black"
              >
                <span>ابدأ جولة جديدة</span>
                <ArrowLeft className="h-4 w-4" />
              </Link>
              <Link
                to="/catalogs?filter=photos"
                onClick={() => playTone('click')}
                className="btn-ghost-arena interactive-pill inline-flex items-center gap-2 rounded-xl px-4 py-3.5 text-xs sm:text-sm font-black"
              >
                <Camera className="h-4 w-4 text-[#5B21B6] dark:text-[#C4B5FD]" />
                <span>تحدّي الصور</span>
              </Link>
            </div>
          </div>
        </section>

        {/* ================= 2. THREE CORE ARENA GAMES ================= */}
        <section id="arena-games" className="mt-7 scroll-mt-24">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {GAMES_SHOWCASE.map((game) => {
              const highlighted = selectedMood && MOOD_PICKS[selectedMood]?.gameId === game.id;
              return (
                <article
                  key={game.id}
                  className={`group interactive-card flex flex-col overflow-hidden rounded-3xl poster-card ${
                    highlighted ? 'selected-catalog-card' : ''
                  }`}
                >
                  <div className="card-sheen">{game.art}</div>

                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-extrabold text-[#554A6B] dark:text-[#A99EC4]">
                          {game.players}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-baseline gap-2">
                        <h3 className="font-display text-2xl font-black text-[#1A1526] group-hover:text-[#5B21B6] dark:group-hover:text-[#C4B5FD]">
                          {game.title}
                        </h3>
                        <span className="text-xs font-black text-[#D6452D] dark:text-[#FF826C]">
                          ({game.subtitle})
                        </span>
                      </div>
                      <p className="mt-2 text-xs sm:text-[13px] leading-relaxed text-[#3E3552] dark:text-[#C4BBD6] font-semibold">
                        {game.description}
                      </p>
                    </div>

                    <div className="mt-5 pt-3.5 border-t border-[#1E1730]/15 dark:border-white/10 flex items-center justify-between gap-2.5">
                      <span className="text-xs font-black text-[#5B21B6] dark:text-[#C4B5FD]">
                        {game.cost}
                      </span>
                      <div className="flex items-center gap-2">
                        <Link
                          to={`/how-to-play#${game.id}`}
                          onClick={() => playTone('click')}
                          className="btn-ghost-arena interactive-pill rounded-xl px-3 py-2 text-xs font-black"
                        >
                          القوانين
                        </Link>
                        <Link
                          to={game.path}
                          onClick={() => playTone('click')}
                          className={`${game.btnClass} interactive-pill inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black`}
                        >
                          <span>العب</span>
                          <ArrowLeft className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* ================= 3. LATEST SPLIT GAMING CATALOGS STRIP ================= */}
        <section className="mt-8">
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="font-display text-lg sm:text-xl font-black text-[#1A1526] flex items-center gap-2">
              <Flame className="h-5 w-5 text-[#D6452D]" />
              أحدث كتالوجات الأنمي المنفصلة (٩ كتالوجات أنمي!)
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
                onClick={() => openCatalogPreview(cat)}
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
                <span className="absolute top-2.5 right-2.5 z-10 rounded-lg border border-[#0E0B17] bg-[#7C3AED] px-2.5 py-0.5 text-[10px] font-black text-white shadow-[2px_2px_0px_#0E0B17]">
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

        {/* ================= 4. SMART GATHERING PICKER («قرعة الجلسة») ================= */}
        <section className="mt-9 rounded-2xl poster-card p-4 sm:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-3">
              <div className="badge-mint flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-[1.5px]">
                <Shuffle className={`h-5 w-5 ${spinning ? 'animate-spin' : ''}`} />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-black text-[#1A1526]">قرعة الجلسة السريعة</h2>
                <p className="text-xs font-medium text-slate-600">
                  حدّد مزاج السهرة أو اسحب قرعة نرشّح لكم اللعبة الأنسب
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {Object.entries(MOOD_PICKS).map(([key, item]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    playTone('click');
                    setSelectedMood(key);
                  }}
                  className={`interactive-pill rounded-xl border-[1.5px] border-[#1E1730] px-3.5 py-2 text-xs font-black transition ${
                    selectedMood === key
                      ? 'bg-[#5B21B6] text-white shadow-[3px_3px_0px_#1E1730]'
                      : 'bg-[#E3DCF0] dark:bg-[#251E38] text-[#1A1526] dark:text-[#F3EFFA] hover:bg-[#D7CEEA] dark:hover:bg-[#31284B]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                onClick={handleRandomMood}
                disabled={spinning}
                className="btn-coral interactive-pill inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black"
              >
                <Shuffle className="h-3.5 w-3.5" />
                <span>اسحب قرعة</span>
              </button>
            </div>
          </div>

          {selectedMood && MOOD_PICKS[selectedMood] && (
            <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border-[1.5px] border-[#1E1730] badge-mint px-4 py-3 animate-pop-in">
              <p className="text-xs sm:text-sm font-black">
                ⚡ ترشيح من أول:{' '}
                <span className="font-bold opacity-90">{MOOD_PICKS[selectedMood].tip}</span>
              </p>
              <Link
                to={MOOD_PICKS[selectedMood].path}
                onClick={() => playTone('click')}
                className="btn-ink interactive-pill inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg px-4 py-1.5 text-xs font-black shrink-0"
              >
                <span>انطلق الآن</span>
                <ArrowLeft className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </section>

        {/* ================= 5. LIVE STREAMER BANNER ================= */}
        <div className="mt-8 rounded-2xl border-2 border-[#1E1730] bg-[#1B162A] p-5 sm:p-6 shadow-[5px_5px_0px_#7C3AED] flex flex-col sm:flex-row items-center justify-between gap-4 text-white">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#D6452D] border border-white/25 text-white">
              <Radio className="h-6 w-6 animate-pulse" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-white">صانع محتوى أو تبث مباشر؟</h3>
              <p className="text-xs sm:text-sm text-slate-300 font-medium mt-0.5">
                شغّل «ساحة البث المباشر» واربط شات TikTok أو Twitch أو Kick بالتقاط فوري لأسرع إجابة!
              </p>
            </div>
          </div>
          <Link
            to="/chat-play"
            onClick={() => playTone('click')}
            className="btn-mint-bright interactive-pill inline-flex items-center gap-2 rounded-xl px-5 py-3 text-xs sm:text-sm font-black shrink-0"
          >
            <span>افتح ساحة البث</span>
            <ArrowUpLeft className="h-4 w-4" />
          </Link>
        </div>

        {/* ================= 6. LIVE 63 REAL-PHOTO CATALOG EXPLORER ================= */}
        <section className="mt-16">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
            <div>
              <span className="badge-mint inline-flex items-center gap-1.5 rounded-xl border-[1.5px] px-3 py-1 text-xs font-black">
                <Layers className="h-3.5 w-3.5" />
                {ALL_CATALOGS.length} كتالوجاً بصور واقعية ·{' '}
                {TOTAL_REAL_QUESTIONS.toLocaleString('ar-SA')} سؤال غير متكرر
              </span>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl font-black text-[#1A1526]">
                مكتبة كتالوجات <span className="text-[#5B21B6] dark:text-[#C4B5FD]">من أول</span>
              </h2>
              <p className="mt-1 text-sm font-medium text-slate-600">
                اضغط على أي كتالوج لمعاينة نماذج أسئلته فوراً، أو انتقل للمكتبة الكاملة لبناء جولتك!
              </p>
            </div>
            <Link
              to="/catalogs"
              onClick={() => playTone('click')}
              className="btn-ink interactive-pill inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs sm:text-sm font-black self-start md:self-auto"
            >
              <span>عرض جميع الـ {ALL_CATALOGS.length} كتالوجاً</span>
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </div>

          {/* 8 Collection Filter Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-5">
            <button
              type="button"
              onClick={() => {
                playTone('click');
                setActiveCollection('الكل');
              }}
              className={`interactive-pill shrink-0 rounded-xl border-[1.5px] border-[#1E1730] px-4 py-2 text-xs font-black transition ${
                activeCollection === 'الكل'
                  ? 'bg-[#5B21B6] text-white shadow-[3px_3px_0px_#1E1730]'
                  : 'bg-[#EDE8F5] dark:bg-[#241D38] text-[#1A1526] dark:text-[#F3EFFA] hover:bg-[#DDD6FE] dark:hover:bg-[#31284B]'
              }`}
            >
              الكل ({ALL_CATALOGS.length})
            </button>
            {CATALOG_COLLECTIONS.map((col) => {
              const count = ALL_CATALOGS.filter((c) => c.collection === col).length;
              return (
                <button
                  key={col}
                  type="button"
                  onClick={() => {
                    playTone('click');
                    setActiveCollection(col);
                  }}
                  className={`interactive-pill shrink-0 rounded-xl border-[1.5px] border-[#1E1730] px-4 py-2 text-xs font-extrabold transition ${
                    activeCollection === col
                      ? 'bg-[#D6452D] text-white shadow-[3px_3px_0px_#1E1730]'
                      : 'bg-[#EDE8F5] dark:bg-[#241D38] text-[#1A1526] dark:text-[#F3EFFA] hover:bg-[#DDD6FE] dark:hover:bg-[#31284B]'
                  }`}
                >
                  {col} ({count})
                </button>
              );
            })}
          </div>

          {/* Real-Photo Interactive Catalog Cards Grid */}
          <div
            key={activeCollection}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5"
          >
            {visibleCatalogs.map((cat, idx) => (
              <div
                key={cat.id}
                style={{ animationDelay: `${Math.min(idx * 30, 240)}ms` }}
                onClick={() => openCatalogPreview(cat)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && openCatalogPreview(cat)}
                className={`group interactive-card animate-stagger-up cursor-pointer overflow-hidden rounded-2xl poster-card flex flex-col justify-between ${
                  tappedId === cat.id ? 'animate-tap-burst' : ''
                }`}
              >
                {/* Real Photograph Header with Hover Sheen */}
                <div className="card-sheen relative h-40 w-full overflow-hidden border-b-[1.5px] border-[#1E1730]">
                  <CatalogCoverArt
                    catalogId={cat.id}
                    accentFrom={cat.accentFrom}
                    accentTo={cat.accentTo}
                    title={cat.title}
                    className="h-full w-full"
                  />
                  <span className="badge-surface absolute top-2.5 right-2.5 z-10 rounded-lg border px-2.5 py-0.5 text-[10px] font-black">
                    {cat.collection}
                  </span>
                  {cat.hasPhotoQuestions ? (
                    <span className="badge-photo absolute top-2.5 left-2.5 z-10 inline-flex items-center gap-1 rounded-lg border px-2.5 py-0.5 text-[10px] font-black">
                      <Camera className="h-3 w-3" />
                      بالصور
                    </span>
                  ) : cat.badgeText ? (
                    <span className="absolute top-2.5 left-2.5 z-10 rounded-lg border border-[#0E0B17] bg-[#7C3AED] px-2.5 py-0.5 text-[10px] font-black text-white shadow-[2px_2px_0px_#0E0B17]">
                      {cat.badgeText}
                    </span>
                  ) : null}
                </div>

                {/* Card Details */}
                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <h3 className="text-sm sm:text-base font-black text-[#1A1526] group-hover:text-[#5B21B6] dark:group-hover:text-[#C4B5FD] transition line-clamp-1">
                      {cat.title}
                    </h3>
                    <p className="mt-1 text-[11px] font-medium text-slate-600 line-clamp-1">
                      {cat.tagline}
                    </p>
                  </div>

                  <div className="mt-3 flex items-center justify-between pt-2.5 border-t border-[#1E1730]/10 dark:border-white/10 text-[11px]">
                    <span className="font-bold text-slate-600">
                      {cat.questions.length} سؤال · {cat.difficulty}
                    </span>
                    <span className="inline-flex items-center gap-1 font-black text-[#D6452D] dark:text-[#FF826C] group-hover:-translate-x-0.5 transition-transform">
                      <Eye className="h-3.5 w-3.5" />
                      معاينة
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ================= 7. PLUM-INK SPEED MINI-QUIZ ================= */}
        <section className="mt-20 rounded-3xl border-2 border-[#1E1730] bg-[#1B162A] text-white p-6 sm:p-9 shadow-[7px_7px_0px_#7C3AED]">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-8">
            <div className="lg:col-span-5 space-y-4">
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-[#D6452D] px-3 py-1 text-xs font-black text-white">
                <Sparkles className="h-3.5 w-3.5" />
                اختبار التحمية السريع
              </span>
              <h2 className="font-display text-3xl sm:text-4xl font-black text-white leading-tight">
                تقدر تجيبها <span className="text-[#7CE3C6]">من أول؟</span>
              </h2>
              <p className="text-sm leading-relaxed text-slate-300">
                جرّب ٤ أسئلة سريعة مباشرة من كتالوجاتنا قبل ما تبدأ الجلسة مع أصحابك — واكتشف مستواك الآن!
              </p>
              <div className="flex items-center gap-3 text-xs font-extrabold text-slate-400">
                <span>
                  السؤال {quizIdx + 1} من {DAILY_SPEED_QUIZ.length}
                </span>
                <span>•</span>
                <span className="text-[#7CE3C6]">
                  نقاطك: {quizScore} / {DAILY_SPEED_QUIZ.length}
                </span>
              </div>
            </div>

            <div className="lg:col-span-7">
              {quizFinished ? (
                <div className="rounded-2xl border border-[#7CE3C6]/40 bg-[#130F21] p-7 text-center animate-pop-in">
                  <Trophy className="mx-auto h-12 w-12 text-[#7CE3C6]" />
                  <h3 className="mt-3 font-display text-2xl font-black text-white">
                    جبت {quizScore} من {DAILY_SPEED_QUIZ.length}!
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm text-slate-300">
                    {quizScore >= 3
                      ? '🔥 كفو عليك! واضح إنك جاهز تكتسح الساحة اليوم!'
                      : 'بداية ممتازة — اجمع الربع وجربوا اللوحة الكاملة!'}
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={resetQuiz}
                      className="btn-ghost-arena interactive-pill inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-black"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      أعد التحمية
                    </button>
                    <Link
                      to="/games/qa/play"
                      onClick={() => playTone('click')}
                      className="btn-mint-bright interactive-pill inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-black"
                    >
                      <span>ابدأ تحدّي اللوحة الحقيقي</span>
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-white/15 bg-[#130F21] p-5 sm:p-6">
                  <span className="inline-block rounded-lg bg-[#5B21B6] border border-white/20 px-2.5 py-1 text-[11px] font-black text-white">
                    من كتالوج: {currentQuiz.catalog}
                  </span>
                  <h3 className="mt-3 text-base sm:text-lg font-black text-white leading-relaxed">
                    {currentQuiz.question}
                  </h3>

                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {currentQuiz.options.map((opt, idx) => {
                      const picked = quizChoice === idx;
                      const isRight = idx === currentQuiz.correctIndex;
                      let cls =
                        'border-white/20 bg-[#231C3A] text-white hover:border-[#7CE3C6] hover:bg-[#2D244A]';
                      if (quizChoice !== null) {
                        if (isRight) {
                          cls = 'border-[#10D9A3] bg-[#0D7C66] text-white animate-pill-pop';
                        } else if (picked) {
                          cls = 'border-[#D6452D] bg-[#D6452D] text-white';
                        } else {
                          cls = 'border-white/10 bg-[#18132B] text-slate-400';
                        }
                      }

                      return (
                        <button
                          key={opt}
                          type="button"
                          disabled={quizChoice !== null}
                          onClick={() => handleQuizPick(idx)}
                          className={`interactive-pill flex items-center justify-between rounded-xl border-[1.5px] px-4 py-3 text-right text-xs sm:text-sm font-black transition ${cls}`}
                        >
                          <span>{opt}</span>
                          {quizChoice !== null && isRight && (
                            <CheckCircle2 className="h-4 w-4 text-white shrink-0" />
                          )}
                          {quizChoice !== null && picked && !isRight && (
                            <XCircle className="h-4 w-4 text-white shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {quizChoice !== null && (
                    <div className="mt-4 flex justify-end">
                      <button
                        type="button"
                        onClick={nextQuizQuestion}
                        className="btn-mint-bright interactive-pill inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-black"
                      >
                        <span>
                          {quizIdx + 1 < DAILY_SPEED_QUIZ.length ? 'السؤال التالي' : 'عرض النتيجة'}
                        </span>
                        <ArrowLeft className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ================= 8. EDITORIAL PASS PACKAGES ================= */}
        <section className="mt-20">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <span className="badge-mint inline-block rounded-xl border-[1.5px] px-3 py-1 text-[11px] font-black">
                بطاقات الجولات والرصيد
              </span>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl font-black text-[#1A1526]">
                باقات مرنة لكل سهرة
              </h2>
              <p className="mt-1 text-sm font-medium text-slate-600">
                رصيد موحّد يفتح لك جميع الألعاب ومكتبة الـ {ALL_CATALOGS.length} كتالوجاً بالكامل — بدفع بنكي موثّق.
              </p>
            </div>
            <Link
              to="/topup"
              onClick={() => playTone('click')}
              className="btn-ghost-arena interactive-pill inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-black self-start sm:self-auto"
            >
              <span>كل الباقات وسجل الفواتير</span>
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {PASS_PACKAGES.map((pkg) => (
              <PassPackageCard key={pkg.id} pkg={pkg} onSelect={handleSelectPackage} />
            ))}
          </div>
        </section>
      </main>

      <Footer />

      {/* ================= CATALOG SAMPLE PREVIEW MODAL (SPRING ANIMATED) ================= */}
      {previewCatalog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D0918]/75 p-4 backdrop-blur-sm animate-backdrop-in"
          onClick={() => setPreviewCatalog(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-3xl border-2 border-[#1E1730] dark:border-[#7C3AED] bg-[#EDE8F5] dark:bg-[#1B162A] shadow-[8px_8px_0px_#7C3AED] animate-pop-in"
          >
            <div className="relative h-48 w-full overflow-hidden border-b-[1.5px] border-[#1E1730]">
              <CatalogCoverArt
                catalogId={previewCatalog.id}
                accentFrom={previewCatalog.accentFrom}
                accentTo={previewCatalog.accentTo}
                title={previewCatalog.title}
                className="h-full w-full"
              />
              <button
                type="button"
                onClick={() => setPreviewCatalog(null)}
                className="badge-surface interactive-pill absolute top-3 left-3 flex h-9 w-9 items-center justify-center rounded-xl border-[1.5px]"
                aria-label="إغلاق"
              >
                <X className="h-4 w-4" />
              </button>
              <div className="absolute bottom-3 right-4 left-4">
                <span className="badge-photo inline-block rounded-lg border px-2.5 py-0.5 text-[10px] font-black">
                  {previewCatalog.collection} · {previewCatalog.questions.length} سؤال غير متكرر
                </span>
                <h3 className="mt-1 font-display text-2xl font-black text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]">
                  {previewCatalog.title}
                </h3>
              </div>
            </div>

            <div className="p-6 pt-4">
              <div className="space-y-2.5">
                <div className="text-xs font-black text-slate-600">نماذج أسئلة من هذا الكتالوج:</div>
                {previewCatalog.questions.slice(0, 3).map((q) => (
                  <div
                    key={q.id}
                    className="rounded-xl border border-[#1E1730]/15 dark:border-[#4C3D70] bg-[#E3DCF0] dark:bg-[#251E38] p-3.5"
                  >
                    <div className="flex items-center justify-between text-[10px] font-black text-[#0D7C66] dark:text-[#6EE7B7]">
                      <span>سؤال بـ {q.points} نقطة</span>
                      <span className="text-slate-500">
                        {q.imageUrl ? '📸 سؤال بصورة' : 'تلميح متاح'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs sm:text-sm font-extrabold text-[#1A1526]">
                      {q.question}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <Link
                  to={`/games/qa/play?catalog=${previewCatalog.id}`}
                  onClick={() => {
                    playTone('correct');
                    setPreviewCatalog(null);
                  }}
                  className="btn-lavender interactive-pill flex-1 rounded-xl py-2.5 text-center text-xs font-black"
                >
                  العب به في سؤال وجواب
                </Link>
                <Link
                  to="/games/letters/play"
                  onClick={() => {
                    playTone('click');
                    setPreviewCatalog(null);
                  }}
                  className="btn-ghost-arena interactive-pill flex-1 rounded-xl py-2.5 text-center text-xs font-black"
                >
                  استخدمه في خلية الحروف
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
