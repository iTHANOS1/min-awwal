import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Radio,
  ArrowLeft,
  Send,
  Trophy,
  Sparkles,
  Users,
  X,
  CheckCircle2,
  Play,
  SkipForward,
  Wifi,
  Eye,
  Clock,
  Shuffle,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { resolveAssetUrl } from '../utils/assetUrl';
import { Footer } from '../components/Footer';
import { QABoardArt, LettersHexArt } from '../components/GameCardArt';
import { ALL_CATALOGS, TOTAL_REAL_QUESTIONS } from '../data/catalogs';
import { LETTER_QUESTIONS_BANK } from '../data/lettersQuestions';
import { useApp } from '../context/AppContext';

type StreamPlatform = 'TikTok' | 'Twitch' | 'Kick';
type ChatMode = 'streamer-vs-chat' | 'two-chat-teams';

interface ChatMsg {
  id: string;
  user: string;
  text: string;
  isWinner?: boolean;
}

const SIMULATED_USERS = [
  'عبدالله_99',
  'ريان_قيمر',
  'سارة_SA',
  'أبو_فهد',
  'نواف_x',
  'شهد_الخليج',
  'خالد_الرياض',
  'مها_لايف',
];

function normalizeArabic(str: string): string {
  return str
    .trim()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\u064B-\u065F]/g, '')
    .toLowerCase();
}

export const ChatPlayPage: React.FC = () => {
  const { playTone, showToast, seenQAIds, markQASeen, seenLetterIds, markLetterSeen } = useApp();

  const [guideOpen, setGuideOpen] = useState(false);
  const [selectedGame, setSelectedGame] = useState<'none' | 'qa' | 'letters'>('none');
  const [selectedCatalogFilter, setSelectedCatalogFilter] = useState<string>('all');
  const [platform, setPlatform] = useState<StreamPlatform>('TikTok');
  const [channelName, setChannelName] = useState('');
  const [mode, setMode] = useState<ChatMode>('streamer-vs-chat');
  const [connected, setConnected] = useState(false);

  const [shuffleSeed, setShuffleSeed] = useState(1);
  const [questionIdx, setQuestionIdx] = useState(0);
  const [streamerScore, setStreamerScore] = useState(0);
  const [chatScore, setChatScore] = useState(0);
  const [winnerBanner, setWinnerBanner] = useState<string | null>(null);
  const [answerRevealed, setAnswerRevealed] = useState(false);
  const [questionTimer, setQuestionTimer] = useState(30);
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([]);
  const [autoBotActive, setAutoBotActive] = useState(true);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const qaPool = useMemo(() => {
    const sourceCats =
      selectedCatalogFilter === 'all'
        ? ALL_CATALOGS
        : ALL_CATALOGS.filter((c) => c.id === selectedCatalogFilter);
    const items = sourceCats.flatMap((c) =>
      c.questions.map((q) => ({
        id: q.id,
        badge: `${c.title} · ${q.points} نقطة`,
        question: q.question,
        answer: q.answer,
        points: q.points,
      }))
    );
    const unseen = items.filter((item) => !seenQAIds.includes(item.id));
    const seen = items.filter((item) => seenQAIds.includes(item.id));
    const shuffle = <T,>(arr: T[]) => [...arr].sort(() => Math.random() - 0.5);
    return [...shuffle(unseen), ...shuffle(seen)];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCatalogFilter, shuffleSeed]);

  const lettersPool = useMemo(() => {
    const items = LETTER_QUESTIONS_BANK.map((q) => ({
      id: q.id,
      badge: `حرف «${q.letter}» · ${q.catalogTitle}`,
      question: q.question,
      answer: q.answer,
      points: 200,
    }));
    const unseen = items.filter((item) => !seenLetterIds.includes(item.id));
    const seen = items.filter((item) => seenLetterIds.includes(item.id));
    const shuffle = <T,>(arr: T[]) => [...arr].sort(() => Math.random() - 0.5);
    return [...shuffle(unseen), ...shuffle(seen)];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shuffleSeed]);

  const currentPool = selectedGame === 'letters' ? lettersPool : qaPool;
  const activeItem = currentPool[questionIdx % Math.max(1, currentPool.length)];

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  useEffect(() => {
    if (!connected || winnerBanner || answerRevealed || questionTimer <= 0) return;
    const t = setTimeout(() => {
      setQuestionTimer((prev) => {
        if (prev <= 6 && prev > 1) playTone('tick');
        return prev - 1;
      });
    }, 1000);
    return () => clearTimeout(t);
  }, [connected, winnerBanner, answerRevealed, questionTimer, playTone]);

  useEffect(() => {
    if (!connected || !activeItem) return;
    if (selectedGame === 'qa') markQASeen([activeItem.id]);
    else if (selectedGame === 'letters') markLetterSeen([activeItem.id]);
  }, [connected, activeItem, selectedGame, markQASeen, markLetterSeen]);

  useEffect(() => {
    if (!connected || !autoBotActive || winnerBanner) return;
    const fillerReplies = [
      'يلا يا شباب سهل هذا!',
      'لحظة أعرف الإجابة!',
      'كفووو حماس البث 🔥',
      'أول واحد يجيبها يطلع اسمه!',
      'مين أسرع من أول ⚡',
    ];
    const iv = setInterval(() => {
      const randUser = SIMULATED_USERS[Math.floor(Math.random() * SIMULATED_USERS.length)];
      const text = fillerReplies[Math.floor(Math.random() * fillerReplies.length)];
      setChatMessages((prev) => [
        ...prev.slice(-25),
        { id: `bot-${Date.now()}`, user: randUser, text },
      ]);
    }, 3200);
    return () => clearInterval(iv);
  }, [connected, autoBotActive, winnerBanner]);

  const handleConnect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!channelName.trim()) {
      showToast('أدخل اسم قناتك أولاً.', 'warning');
      return;
    }
    playTone('correct');
    setConnected(true);
    setChatMessages([
      {
        id: 'sys-1',
        user: 'ساحة من أول',
        text: `تم ربط شات ${platform} (${channelName}) بنجاح! اكتب الجواب في الشات لتجربة الالتقاط الفوري.`,
      },
    ]);
    showToast(`تم ربط بث ${platform} بنجاح!`, 'success');
  };

  const checkAnswerMatch = (userText: string, expectedAnswer: string): boolean => {
    const u = normalizeArabic(userText);
    const a = normalizeArabic(expectedAnswer);
    if (!u || u.length < 2) return false;
    const coreWords = a
      .replace(/[()«»]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2);
    return u.includes(a) || a.includes(u) || coreWords.some((w) => u.includes(w));
  };

  const submitChatMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const userText = chatInput.trim();
    const sender = 'أنت_المشاهد';
    setChatInput('');

    const matched = !winnerBanner && checkAnswerMatch(userText, activeItem.answer);
    setChatMessages((prev) => [
      ...prev.slice(-25),
      { id: `u-${Date.now()}`, user: sender, text: userText, isWinner: matched },
    ]);

    if (matched) {
      playTone('win');
      setChatScore((s) => s + activeItem.points);
      setWinnerBanner(`⚡ جابها ${sender} من أول! (${userText}) — +${activeItem.points} للشات`);
    } else {
      playTone('click');
    }
  };

  const simulateViewerWin = () => {
    if (winnerBanner) return;
    const winnerName = SIMULATED_USERS[Math.floor(Math.random() * SIMULATED_USERS.length)];
    const cleanAns = activeItem.answer.split('(')[0].trim();
    setChatMessages((prev) => [
      ...prev.slice(-25),
      { id: `win-${Date.now()}`, user: winnerName, text: cleanAns, isWinner: true },
    ]);
    playTone('win');
    setChatScore((s) => s + activeItem.points);
    setWinnerBanner(`⚡ جابها ${winnerName} من أول! (${cleanAns}) — +${activeItem.points} للشات`);
  };

  const nextQuestion = () => {
    playTone('click');
    setWinnerBanner(null);
    setAnswerRevealed(false);
    setQuestionTimer(30);
    setQuestionIdx((i) => i + 1);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar variant="chat" onOpenChatGuide={() => setGuideOpen(true)} />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 pt-8 pb-16">
        {selectedGame === 'none' && (
          <>
            <section className="arena-hero-stage arena-mesh rounded-3xl overflow-hidden">
              <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-8 p-6 sm:p-10">
                <div className="lg:col-span-6 space-y-5">
                  <div className="inline-flex items-center gap-2 rounded-lg border border-[#151B26] bg-white px-3.5 py-1 text-xs font-black text-[#D6452D]">
                    <Radio className="h-3.5 w-3.5 animate-pulse" />
                    <span>TikTok · Twitch · Kick</span>
                  </div>
                  <h1 className="font-display text-4xl sm:text-5xl font-black leading-[1.12] text-[#151B26]">
                    اربط بثّك المباشر.
                    <br />
                    <span className="text-[#0A6656]">وخَلّ الجمهور ينافس!</span>
                  </h1>
                  <p className="text-sm sm:text-base font-bold leading-relaxed text-slate-700 max-w-md">
                    العب ضد متابعينك أو قسّمهم لفريقين من مكتبة {ALL_CATALOGS.length} كتالوجاً بـ {TOTAL_REAL_QUESTIONS.toLocaleString('ar-SA')} سؤال غير متكرر — وأسرع جواب في الشات يُلتقط تلقائياً!
                  </p>
                  <div className="pt-1 flex flex-wrap gap-3">
                    <a
                      href="#chat-games"
                      className="btn-ink inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-black"
                    >
                      <span>اختر لعبة البث</span>
                      <ArrowLeft className="h-4 w-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setGuideOpen(true)}
                      className="btn-ghost-arena rounded-xl px-5 py-3 text-sm font-black"
                    >
                      دليل الربط السريع
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-6">
                  <div className="overflow-hidden rounded-2xl border-2 border-[#151B26] bg-[#151B26] shadow-[6px_6px_0px_#151B26]">
                    <img
                      src={resolveAssetUrl('/assets/catalogs/gaming-world.jpg')}
                      alt="ساحة البث المباشر في منصة من أول"
                      className="h-60 sm:h-72 w-full object-cover"
                    />
                  </div>
                </div>
              </div>
            </section>

            <section id="chat-games" className="mt-14 scroll-mt-24">
              <h2 className="font-display text-2xl sm:text-3xl font-black text-[#151B26] mb-6">
                ألعاب ساحة البث المباشر
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="group overflow-hidden rounded-3xl poster-card poster-card-hover">
                  <QABoardArt />
                  <div className="p-6">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                      <span>المذيع ضد الشات أو فريقان من الجمهور</span>
                      <span className="rounded-lg bg-[#E6F7F2] px-2.5 py-0.5 font-black text-[#0A6656]">
                        جولتان
                      </span>
                    </div>
                    <h3 className="mt-2 font-display text-2xl font-black text-[#151B26]">
                      تحدّي اللوحة مع الشات
                    </h3>
                    <p className="mt-2 text-sm font-medium text-slate-600">
                      {TOTAL_REAL_QUESTIONS.toLocaleString('ar-SA')} سؤالاً متجدداً من {ALL_CATALOGS.length} كتالوجاً تُحسم بأسرع إجابة في الشات المباشر.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        playTone('click');
                        setSelectedGame('qa');
                        setConnected(false);
                        setQuestionIdx(0);
                      }}
                      className="mt-5 btn-mint w-full rounded-xl py-3 text-sm font-black"
                    >
                      افتح ساحة سؤال وجواب للبث
                    </button>
                  </div>
                </div>

                <div className="group overflow-hidden rounded-3xl poster-card poster-card-hover">
                  <LettersHexArt />
                  <div className="p-6">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                      <span>المذيع ضد الشات أو فريقان من الجمهور</span>
                      <span className="rounded-lg bg-[#FDECE8] px-2.5 py-0.5 font-black text-[#B93822]">
                        جولة واحدة
                      </span>
                    </div>
                    <h3 className="mt-2 font-display text-2xl font-black text-[#151B26]">
                      سباق المسار مع الشات
                    </h3>
                    <p className="mt-2 text-sm font-medium text-slate-600">
                      أسئلة الحروف العربية السريعة مع التفاعل المباشر والتقاط اسم المشاهد الأسرع.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        playTone('click');
                        setSelectedGame('letters');
                        setConnected(false);
                        setQuestionIdx(0);
                      }}
                      className="mt-5 btn-coral w-full rounded-xl py-3 text-sm font-black"
                    >
                      افتح ساحة الحروف للبث
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

        {selectedGame !== 'none' && !connected && (
          <div className="mx-auto max-w-xl animate-pop-in">
            <button
              type="button"
              onClick={() => setSelectedGame('none')}
              className="mb-5 text-xs font-black text-slate-600 hover:text-[#151B26]"
            >
              → الرجوع لألعاب البث
            </button>

            <form onSubmit={handleConnect} className="rounded-3xl poster-card p-6 sm:p-8 space-y-6">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#FDECE8] border border-[#D6452D]/35 px-3 py-1 text-xs font-black text-[#B93822]">
                  <Radio className="h-3.5 w-3.5" />
                  {selectedGame === 'qa' ? 'تحدّي اللوحة مع الشات' : 'سباق المسار مع الشات'}
                </span>
                <h1 className="mt-3 font-display text-2xl sm:text-3xl font-black text-[#151B26]">
                  إعداد الاتصال بالبث المباشر
                </h1>
              </div>

              <div>
                <label className="block text-xs font-black text-[#151B26] mb-2">منصة البث</label>
                <div className="grid grid-cols-3 gap-2.5">
                  {(['TikTok', 'Twitch', 'Kick'] as StreamPlatform[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPlatform(p)}
                      className={`rounded-xl border-[1.5px] border-[#151B26] py-3 text-sm font-black transition ${
                        platform === p
                          ? 'bg-[#0D7C66] text-white'
                          : 'bg-[#F7F4ED] text-[#151B26] hover:bg-white'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-[#151B26] mb-1.5">
                  اسم القناة على {platform}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={channelName}
                  onChange={(e) => setChannelName(e.target.value)}
                  placeholder="@username"
                  className="w-full rounded-xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] px-4 py-3 text-sm font-black text-[#151B26] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-[#151B26] mb-2">نظام المواجهة</label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setMode('streamer-vs-chat')}
                    className={`rounded-xl border-[1.5px] border-[#151B26] p-3.5 text-right transition ${
                      mode === 'streamer-vs-chat'
                        ? 'bg-[#E6F7F2] text-[#151B26] shadow-[3px_3px_0px_#151B26]'
                        : 'bg-[#F7F4ED] text-slate-600'
                    }`}
                  >
                    <div className="text-sm font-black">المذيع ضد الشات</div>
                    <div className="text-[11px] text-slate-600 mt-0.5">أنت ضد كل المتابعين</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('two-chat-teams')}
                    className={`rounded-xl border-[1.5px] border-[#151B26] p-3.5 text-right transition ${
                      mode === 'two-chat-teams'
                        ? 'bg-[#FDECE8] text-[#151B26] shadow-[3px_3px_0px_#151B26]'
                        : 'bg-[#F7F4ED] text-slate-600'
                    }`}
                  >
                    <div className="text-sm font-black">فريقان من المتابعين</div>
                    <div className="text-[11px] text-slate-600 mt-0.5">تنافس مباشر بين الشات</div>
                  </button>
                </div>
              </div>

              {selectedGame === 'qa' && (
                <div>
                  <label className="block text-xs font-black text-[#151B26] mb-1.5">
                    كتالوج أسئلة البث
                  </label>
                  <select
                    value={selectedCatalogFilter}
                    onChange={(e) => {
                      setSelectedCatalogFilter(e.target.value);
                      setQuestionIdx(0);
                    }}
                    className="w-full rounded-xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] px-4 py-3 text-xs sm:text-sm font-bold text-[#151B26] focus:bg-white focus:outline-none"
                  >
                    <option value="all">جميع الكتالوجات عشوائياً بدون تكرار ({ALL_CATALOGS.length} كتالوج)</option>
                    {ALL_CATALOGS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title} ({c.collection})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button
                type="submit"
                className="btn-mint w-full inline-flex items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-black"
              >
                <Wifi className="h-4 w-4" />
                بدء الاتصال وتشغيل الساحة
              </button>
            </form>
          </div>
        )}

        {selectedGame !== 'none' && connected && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-pop-in">
            <div className="lg:col-span-8 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl poster-card p-4">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#E6F7F2] border border-[#0D7C66]/40 px-3 py-1 text-xs font-black text-[#0A6656]">
                  <span className="h-2 w-2 rounded-full bg-[#0D7C66] animate-pulse" />
                  متصل بـ {platform} ({channelName})
                </span>

                <div className="flex items-center gap-3 text-sm font-black">
                  <div className="rounded-xl bg-[#E6F7F2] border border-[#151B26] px-4 py-1.5 text-[#0A6656]">
                    {mode === 'streamer-vs-chat' ? 'المذيع' : 'فريق ١'}:{' '}
                    <span className="text-[#151B26]">{streamerScore}</span>
                  </div>
                  <div className="rounded-xl bg-[#FDECE8] border border-[#151B26] px-4 py-1.5 text-[#B93822]">
                    {mode === 'streamer-vs-chat' ? 'الشات' : 'فريق ٢'}:{' '}
                    <span className="text-[#151B26]">{chatScore}</span>
                  </div>
                </div>
              </div>

              <div className="rounded-3xl poster-card p-6 sm:p-9 text-center">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <span className="inline-block rounded-lg border border-[#151B26] bg-[#C4EFE0] px-4 py-1 text-xs font-black text-[#0A6656]">
                    {activeItem.badge}
                  </span>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-xl border border-[#151B26] px-3 py-1 text-xs font-black ${
                        questionTimer <= 5
                          ? 'bg-[#D6452D] text-white'
                          : 'bg-[#F7F4ED] text-[#151B26]'
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      {questionTimer} ث
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        playTone('click');
                        setShuffleSeed((s) => s + 1);
                        setQuestionIdx(0);
                        setWinnerBanner(null);
                        setAnswerRevealed(false);
                        setQuestionTimer(30);
                      }}
                      className="rounded-xl border border-[#151B26]/25 bg-[#F7F4ED] px-2.5 py-1 text-[11px] font-black text-[#151B26] hover:bg-white transition"
                    >
                      <Shuffle className="h-3.5 w-3.5 inline ml-1" />
                      خلط
                    </button>
                  </div>
                </div>

                <h2 className="mt-4 font-display text-2xl sm:text-4xl font-black leading-relaxed text-[#151B26]">
                  {activeItem.question}
                </h2>

                {winnerBanner ? (
                  <div className="mt-6 rounded-2xl border-2 border-[#0D7C66] bg-[#E6F7F2] p-5 animate-pop-in">
                    <div className="flex items-center justify-center gap-2 text-[#0A6656] font-black text-base sm:text-lg">
                      <Trophy className="h-5 w-5" />
                      <span>{winnerBanner}</span>
                    </div>
                    <div className="mt-2 text-sm font-bold text-slate-700">
                      الإجابة الصحيحة: <strong className="text-[#151B26]">{activeItem.answer}</strong>
                    </div>
                  </div>
                ) : answerRevealed ? (
                  <div className="mt-6 rounded-2xl border-2 border-[#B45309] bg-[#FEF3DC] p-5 animate-pop-in">
                    <div className="text-xs font-black text-[#9A5609]">الإجابة الصحيحة</div>
                    <div className="mt-1 font-display text-2xl sm:text-3xl font-black text-[#151B26]">
                      {activeItem.answer}
                    </div>
                  </div>
                ) : (
                  <p className="mt-5 text-xs font-bold text-slate-500">
                    بانتظار أول إجابة صحيحة في الشات... (جرّب كتابة الإجابة في صندوق الشات!)
                  </p>
                )}

                <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
                  {!winnerBanner && !answerRevealed && (
                    <button
                      type="button"
                      onClick={() => {
                        playTone('click');
                        setAnswerRevealed(true);
                      }}
                      className="btn-ghost-arena inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-black"
                    >
                      <Eye className="h-3.5 w-3.5 text-[#0D7C66]" />
                      كشف الإجابة
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      playTone('correct');
                      setStreamerScore((s) => s + activeItem.points);
                      setWinnerBanner(`تم احتساب +${activeItem.points} لصالح ${mode === 'streamer-vs-chat' ? 'المذيع' : 'فريق ١'}!`);
                    }}
                    disabled={Boolean(winnerBanner)}
                    className="btn-mint rounded-xl px-4 py-2.5 text-xs font-black"
                  >
                    نقطة للمذيع / فريق ١
                  </button>
                  <button
                    type="button"
                    onClick={simulateViewerWin}
                    disabled={Boolean(winnerBanner)}
                    className="btn-ghost-arena rounded-xl px-4 py-2.5 text-xs font-black"
                  >
                    <Play className="inline h-3.5 w-3.5 ml-1 text-[#D6452D]" />
                    محاكاة جواب مشاهد
                  </button>
                  <button
                    type="button"
                    onClick={nextQuestion}
                    className="btn-coral inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-black"
                  >
                    <span>السؤال التالي</span>
                    <SkipForward className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                <button type="button" onClick={() => setAutoBotActive((v) => !v)} className="hover:text-[#151B26]">
                  رسائل الجمهور التجريبية: {autoBotActive ? 'مفعّلة 🟢' : 'متوقفة ⚪'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConnected(false);
                    setSelectedGame('none');
                  }}
                  className="text-[#D6452D] font-black hover:underline"
                >
                  إنهاء البث
                </button>
              </div>
            </div>

            {/* Live Chat Sidebar */}
            <div className="lg:col-span-4 flex h-[480px] flex-col rounded-3xl poster-card overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#151B26]/15 bg-[#F7F4ED] px-4 py-3">
                <div className="flex items-center gap-2 text-xs font-black text-[#151B26]">
                  <Users className="h-4 w-4 text-[#D6452D]" />
                  <span>شات {platform} المباشر</span>
                </div>
                <span className="text-[11px] font-black text-[#0D7C66]">رصد تلقائي ✓</span>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-2.5 text-xs">
                {chatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-xl px-3 py-2 font-medium ${
                      msg.isWinner
                        ? 'border-2 border-[#0D7C66] bg-[#E6F7F2] text-[#151B26]'
                        : 'bg-[#F7F4ED] text-slate-700'
                    }`}
                  >
                    <span className="font-black text-[#0A6656] ml-1.5">{msg.user}:</span>
                    <span>{msg.text}</span>
                    {msg.isWinner && (
                      <span className="mr-2 inline-flex items-center gap-1 rounded bg-[#0D7C66] px-1.5 py-0.5 text-[10px] font-black text-white">
                        <CheckCircle2 className="h-3 w-3" />
                        من أول!
                      </span>
                    )}
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>

              <form onSubmit={submitChatMessage} className="border-t border-[#151B26]/15 p-3 flex gap-2 bg-white">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="جرّب كتابة الجواب كمشاهد..."
                  className="flex-1 rounded-xl border border-[#151B26]/30 bg-[#F7F4ED] px-3 py-2 text-xs font-bold text-[#151B26] placeholder:text-slate-500 focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0D7C66] text-white border border-[#151B26]"
                  aria-label="إرسال"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>
        )}
      </main>

      <Footer />

      {guideOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#151B26]/70 p-4 backdrop-blur-sm"
          onClick={() => setGuideOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border-2 border-[#151B26] bg-white p-6 shadow-[8px_8px_0px_#0D7C66] animate-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-black text-[#151B26] flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-[#0D7C66]" />
                دليل ساحة البث المباشر
              </h3>
              <button type="button" onClick={() => setGuideOpen(false)} className="text-slate-500 hover:text-[#151B26]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <ol className="space-y-3 text-xs sm:text-sm font-medium leading-relaxed text-slate-700 list-decimal list-inside">
              <li>اختر لعبة البث: <strong className="text-[#151B26]">تحدّي اللوحة</strong> أو <strong className="text-[#151B26]">سباق المسار</strong>.</li>
              <li>حدد منصة البث (<strong className="text-[#151B26]">TikTok / Twitch / Kick</strong>) وأدخل اسم قناتك.</li>
              <li>أول مشاهد يكتب الجواب الصحيح يُلتقط اسمه تلقائياً وتُضاف النقاط على الشاشة.</li>
              <li>يمكنك الاعتماد اليدوي أو الانتقال الفوري للسؤال التالي بأي لحظة.</li>
            </ol>
            <button type="button" onClick={() => setGuideOpen(false)} className="mt-6 w-full btn-mint rounded-xl py-2.5 text-xs font-black">
              جاهز للبث!
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
