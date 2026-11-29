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
  Loader2,
  Flame,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { resolveAssetUrl } from '../utils/assetUrl';
import { Footer } from '../components/Footer';
import { QABoardArt, LettersHexArt } from '../components/GameCardArt';
import { ALL_CATALOGS, TOTAL_REAL_QUESTIONS } from '../data/catalogs';
import { LETTER_QUESTIONS_BANK } from '../data/lettersQuestions';
import { useApp } from '../context/AppContext';
import {
  type LiveChatMessage,
  type KickChannelInfo,
  resolveKickChannel,
  fetchKickPusherCredentials,
  connectKickChat,
  connectTwitchChat,
  stripKickEmotesForMatching,
} from '../utils/liveChat';

type StreamPlatform = 'Kick' | 'Twitch' | 'TikTok';
type ChatMode = 'streamer-vs-chat' | 'two-chat-teams';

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
  const [platform, setPlatform] = useState<StreamPlatform>('Kick');
  const [channelName, setChannelName] = useState('');
  const [kickChannelInfo, setKickChannelInfo] = useState<KickChannelInfo | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [mode, setMode] = useState<ChatMode>('streamer-vs-chat');
  const [connected, setConnected] = useState(false);
  const [connectionStatusText, setConnectionStatusText] = useState('');

  const [shuffleSeed, setShuffleSeed] = useState(1);
  const [questionIdx, setQuestionIdx] = useState(0);
  const [streamerScore, setStreamerScore] = useState(0);
  const [chatScore, setChatScore] = useState(0);
  const [winnerBanner, setWinnerBanner] = useState<string | null>(null);
  const [answerRevealed, setAnswerRevealed] = useState(false);
  const [questionTimer, setQuestionTimer] = useState(30);
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<LiveChatMessage[]>([]);
  const [autoBotActive, setAutoBotActive] = useState(false); // المعاينة التجريبية متوقفة افتراضياً عند وجود شات فعلي
  const [isScrolledUp, setIsScrolledUp] = useState(false);
  const isAtBottomRef = useRef(true);

  const chatContainerRef = useRef<HTMLDivElement | null>(null);
  const chatDisconnectRef = useRef<(() => void) | null>(null);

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

  // Refs لتفادي stale closure في callbacks الخاص بـ WebSockets
  const activeItemRef = useRef(activeItem);
  activeItemRef.current = activeItem;
  const winnerBannerRef = useRef(winnerBanner);
  winnerBannerRef.current = winnerBanner;

  const handleChatScroll = () => {
    const el = chatContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    // إذا رفع المستخدم لأعلى بأكثر من 50 بكسل، نوقف التمرير التلقائي تماماً ليقرأ براحته
    const atBottom = distanceFromBottom < 50;
    isAtBottomRef.current = atBottom;
    setIsScrolledUp(!atBottom);
  };

  const scrollToBottom = () => {
    const el = chatContainerRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    isAtBottomRef.current = true;
    setIsScrolledUp(false);
  };

  useEffect(() => {
    const el = chatContainerRef.current;
    if (!el) return;
    // التمرير للأسفل فقط إذا كان المستخدم بالأسفل أصلاً، أما إذا رفع فوق فلا ننزله نهائياً
    if (isAtBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [chatMessages]);

  useEffect(() => {
    return () => {
      chatDisconnectRef.current?.();
      chatDisconnectRef.current = null;
    };
  }, []);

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

  // رسائل محاكاة تجريبية (فقط عند التفعيل اليدوي لحالات التجربة غير الحية)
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
        ...prev.slice(-30),
        {
          id: `bot-${Date.now()}-${Math.random()}`,
          user: randUser,
          text,
          platform: 'Manual',
          timestamp: Date.now(),
        },
      ]);
    }, 4500);
    return () => clearInterval(iv);
  }, [connected, autoBotActive, winnerBanner]);

  const checkAnswerMatch = (userText: string, expectedAnswer: string): boolean => {
    const u = normalizeArabic(userText);
    const a = normalizeArabic(expectedAnswer);
    if (!u || u.length < 2) return false;
    const cleanExpected = a.replace(/[()«»]/g, ' ');
    const coreWords = cleanExpected
      .split(/\s+/)
      .filter((w) => w.length >= 2);

    return u.includes(a) || a.includes(u) || (coreWords.length > 0 && coreWords.every((w) => u.includes(w)));
  };

  /**
   * معالجة الرسائل الحية القادمة من شات Kick أو Twitch
   */
  const handleIncomingLiveMessage = (msg: LiveChatMessage) => {
    const curActive = activeItemRef.current;
    const curBanner = winnerBannerRef.current;

    const cleanMatchText = stripKickEmotesForMatching(msg.text);
    const matched = !curBanner && curActive && checkAnswerMatch(cleanMatchText, curActive.answer);

    setChatMessages((prev) => [
      ...prev.slice(-45),
      { ...msg, isWinner: Boolean(matched) },
    ]);

    if (matched && curActive) {
      playTone('win');
      setChatScore((s) => s + curActive.points);
      const winBannerText = `⚡ جابها ${msg.user} من أول عبر شات ${msg.platform}! (${cleanMatchText || curActive.answer}) — +${curActive.points} للشات`;
      setWinnerBanner(winBannerText);
      showToast(`🏆 إجابة صحيحة من المشاهد ${msg.user} عبر الشات المباشر!`, 'success');
    }
  };

  /**
   * بدء الاتصال الفعلي بالبث المباشر
   */
  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!channelName.trim()) {
      showToast('أدخل اسم قناتك أولاً.', 'warning');
      return;
    }

    setIsConnecting(true);
    setConnectionStatusText('جاري التحقق من القناة...');

    // إغلاق أي اتصال قديم
    chatDisconnectRef.current?.();
    chatDisconnectRef.current = null;

    try {
      if (platform === 'Kick') {
        setConnectionStatusText('جاري جلب بيانات القناة وغرفة الشات من Kick...');
        const channelInfo = await resolveKickChannel(channelName);
        setKickChannelInfo(channelInfo);

        setConnectionStatusText(`تم العثور على @${channelInfo.username}. جاري ربط شات الغرفة (#${channelInfo.chatroomId})...`);
        const creds = await fetchKickPusherCredentials(channelInfo.channelId);

        const disconnect = connectKickChat({
          chatroomId: channelInfo.chatroomId,
          credentials: creds,
          onConnected: () => {
            playTone('correct');
            setConnected(true);
            setIsConnecting(false);
            setConnectionStatusText(`متصل بروم شات Kick (غرفة ${channelInfo.chatroomId})`);
            showToast(`تم ربط شات Kick للقناة @${channelInfo.username} بنجاح!`, 'success');
            setChatMessages([
              {
                id: `sys-${Date.now()}`,
                user: 'ساحة من أول',
                text: `🟢 تم ربط شات Kick الفعلي بنجاح مع @${channelInfo.username}! أي رسالة تُكتب في شات البث ستظهر هنا فوراً ويُلتقط أسرع جواب تلقائياً.`,
                platform: 'Kick',
                timestamp: Date.now(),
              },
            ]);
          },
          onDisconnected: () => {
            setConnectionStatusText('انقطع الاتصال، جاري إعادة المحاولة تلقائياً...');
          },
          onError: (err) => {
            console.warn('Kick WS notice:', err);
          },
          onMessage: (msg) => {
            handleIncomingLiveMessage(msg);
          },
        });

        chatDisconnectRef.current = disconnect;
      } else if (platform === 'Twitch') {
        const cleanChan = channelName.replace(/^#/, '').trim();
        setConnectionStatusText(`جاري الاتصال بشات Twitch للقناة #${cleanChan}...`);

        const disconnect = connectTwitchChat({
          channel: cleanChan,
          onConnected: () => {
            playTone('correct');
            setConnected(true);
            setIsConnecting(false);
            setConnectionStatusText(`متصل بشات Twitch (#${cleanChan})`);
            showToast(`تم ربط شات Twitch بنجاح!`, 'success');
            setChatMessages([
              {
                id: `sys-${Date.now()}`,
                user: 'ساحة من أول',
                text: `🟢 تم ربط شات Twitch الفعلي مع #${cleanChan}!`,
                platform: 'Twitch',
                timestamp: Date.now(),
              },
            ]);
          },
          onMessage: (msg) => {
            handleIncomingLiveMessage(msg);
          },
        });

        chatDisconnectRef.current = disconnect;
      } else {
        // TikTok
        setConnected(true);
        setIsConnecting(false);
        playTone('correct');
        showToast('تم تفعيل وضع شات TikTok.', 'success');
        setChatMessages([
          {
            id: `sys-${Date.now()}`,
            user: 'ساحة من أول',
            text: `تم تفعيل ساحة البث لـ TikTok (@${channelName}). يمكنك إدخال الأجوبة يدوياً أو استخدام رسائل المحاكاة.`,
            platform: 'Manual',
            timestamp: Date.now(),
          },
        ]);
      }
    } catch (err: any) {
      setIsConnecting(false);
      showToast(err.message || 'تعذر الاتصال بالبث المباشر. تأكد من اسم القناة أو جرب اسم مستخدم نشط.', 'error');
    }
  };

  const handleDisconnect = () => {
    chatDisconnectRef.current?.();
    chatDisconnectRef.current = null;
    setConnected(false);
    setIsConnecting(false);
    setKickChannelInfo(null);
    setSelectedGame('none');
    playTone('click');
    showToast('تم إنهاء جلسة البث والاتصال.', 'info');
  };

  const submitChatMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const userText = chatInput.trim();
    const sender = 'أنت_المشاهد';
    setChatInput('');

    handleIncomingLiveMessage({
      id: `manual-${Date.now()}`,
      user: sender,
      text: userText,
      platform: 'Manual',
      timestamp: Date.now(),
    });
  };

  const simulateViewerWin = () => {
    if (winnerBanner) return;
    const winnerName = SIMULATED_USERS[Math.floor(Math.random() * SIMULATED_USERS.length)];
    const cleanAns = activeItem.answer.split('(')[0].trim();
    handleIncomingLiveMessage({
      id: `win-${Date.now()}`,
      user: winnerName,
      text: cleanAns,
      platform: 'Manual',
      timestamp: Date.now(),
    });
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
                  <div className="inline-flex items-center gap-2 rounded-lg border border-[#151B26] bg-[#53FC18]/20 px-3.5 py-1 text-xs font-black text-[#0A6656]">
                    <Radio className="h-3.5 w-3.5 animate-pulse text-[#0D7C66]" />
                    <span>ربط حقيقي فوري: Kick · Twitch</span>
                  </div>
                  <h1 className="font-display text-4xl sm:text-5xl font-black leading-[1.12] text-[#151B26]">
                    اربط بثّك المباشر.
                    <br />
                    <span className="text-[#0A6656]">وخَلّ شات Kick ينافس!</span>
                  </h1>
                  <p className="text-sm sm:text-base font-bold leading-relaxed text-slate-700 max-w-md">
                    العب ضد متابعينك مباشرة — رسائل شات Kick تُقرأ لحظياً وتُلتقط الإجابة الصحيحة وأسرع مشاهد تلقائياً وبدون أي محاكاة وهمية!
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
                      <span>المذيع ضد شات البث أو فريقان</span>
                      <span className="rounded-lg bg-[#E6F7F2] px-2.5 py-0.5 font-black text-[#0A6656]">
                        ربط فوري مباشر
                      </span>
                    </div>
                    <h3 className="mt-2 font-display text-2xl font-black text-[#151B26]">
                      تحدّي اللوحة مع شات Kick
                    </h3>
                    <p className="mt-2 text-sm font-medium text-slate-600">
                      {TOTAL_REAL_QUESTIONS.toLocaleString('ar-SA')} سؤالاً متجدداً من {ALL_CATALOGS.length} كتالوجاً تُحسم بأسرع إجابة يكتبها المشاهدون في شات البث.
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
                      <span>المذيع ضد شات البث أو فريقان</span>
                      <span className="rounded-lg bg-[#FDECE8] px-2.5 py-0.5 font-black text-[#B93822]">
                        جولة سريعة
                      </span>
                    </div>
                    <h3 className="mt-2 font-display text-2xl font-black text-[#151B26]">
                      سباق المسار مع شات Kick
                    </h3>
                    <p className="mt-2 text-sm font-medium text-slate-600">
                      أسئلة الحروف العربية السريعة مع التقاط تلقائي لاسم المشاهد الأسرع مباشرة من الشات.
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
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#53FC18]/25 border border-[#151B26] px-3 py-1 text-xs font-black text-[#0A6656]">
                  <Radio className="h-3.5 w-3.5 text-[#0D7C66] animate-pulse" />
                  {selectedGame === 'qa' ? 'تحدّي اللوحة مع الشات الفعلي' : 'سباق المسار مع الشات الفعلي'}
                </span>
                <h1 className="mt-3 font-display text-2xl sm:text-3xl font-black text-[#151B26]">
                  إعداد ربط الشات الفعلي
                </h1>
                <p className="mt-1 text-xs text-slate-600 font-bold">
                  اتصال مباشر بسيرفرات البث لرصد رسائل المشاهدين الحية لحظة بلحظة.
                </p>
              </div>

              <div>
                <label className="block text-xs font-black text-[#151B26] mb-2">منصة البث المباشر</label>
                <div className="grid grid-cols-3 gap-2.5">
                  {(['Kick', 'Twitch', 'TikTok'] as StreamPlatform[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPlatform(p)}
                      className={`rounded-xl border-[1.5px] border-[#151B26] py-3 text-sm font-black transition relative ${
                        platform === p
                          ? p === 'Kick'
                            ? 'bg-[#151B26] text-[#53FC18] shadow-[3px_3px_0px_#53FC18]'
                            : 'bg-[#0D7C66] text-white shadow-[3px_3px_0px_#151B26]'
                          : 'bg-[#F7F4ED] text-[#151B26] hover:bg-white'
                      }`}
                    >
                      {p === 'Kick' && (
                        <span className="absolute -top-2 left-2 rounded bg-[#53FC18] text-[#151B26] px-1 py-0.2 text-[9px] font-black uppercase">
                          فعلي
                        </span>
                      )}
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-[#151B26] mb-1.5">
                  اسم قناتك أو رابطها على {platform}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={channelName}
                  onChange={(e) => setChannelName(e.target.value)}
                  placeholder={
                    platform === 'Kick'
                      ? 'مثال: kick.com/sxb أو sxb'
                      : platform === 'Twitch'
                      ? 'مثال: twitch.tv/shroud أو shroud'
                      : '@username'
                  }
                  className="w-full rounded-xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] px-4 py-3 text-sm font-black text-[#151B26] focus:bg-white focus:outline-none placeholder:text-slate-400"
                />
                <div className="mt-2 flex items-center justify-between text-[11px] font-bold text-slate-500">
                  <span>
                    {platform === 'Kick'
                      ? 'اكتب الرابط مثل kick.com/username أو اسم المستخدم فقط بدون https.'
                      : 'اكتب اسم المستخدم أو رابط القناة مباشرة.'}
                  </span>
                  {platform === 'Kick' && (
                    <button
                      type="button"
                      onClick={() => setChannelName('sxb')}
                      className="text-[#0D7C66] font-black underline hover:text-[#151B26]"
                    >
                      جرّب قناة نشطة الآن (sxb)
                    </button>
                  )}
                </div>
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

              {isConnecting && (
                <div className="rounded-xl border border-[#0D7C66] bg-[#E6F7F2] p-3 flex items-center gap-2.5 text-xs font-black text-[#0A6656] animate-pulse">
                  <Loader2 className="h-4 w-4 animate-spin text-[#0D7C66]" />
                  <span>{connectionStatusText || 'جاري الاتصال بالسيرفر الفعلي...'}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isConnecting}
                className="btn-mint w-full inline-flex items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-black disabled:opacity-50"
              >
                {isConnecting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>جاري الربط...</span>
                  </>
                ) : (
                  <>
                    <Wifi className="h-4 w-4" />
                    <span>بدء الاتصال الفعلي وتشغيل الساحة</span>
                  </>
                )}
              </button>
            </form>
          </div>
        )}

        {selectedGame !== 'none' && connected && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-pop-in">
            <div className="lg:col-span-8 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl poster-card p-4">
                <div className="flex items-center gap-3">
                  {kickChannelInfo?.profilePic ? (
                    <img
                      src={kickChannelInfo.profilePic}
                      alt={channelName}
                      className="h-9 w-9 rounded-full border border-[#151B26] object-cover"
                    />
                  ) : (
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#151B26] text-[#53FC18] font-black text-xs">
                      {platform === 'Kick' ? 'K' : 'T'}
                    </div>
                  )}

                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#E6F7F2] border border-[#0D7C66]/40 px-2.5 py-0.5 text-xs font-black text-[#0A6656]">
                      <span className="h-2 w-2 rounded-full bg-[#0D7C66] animate-pulse" />
                      متصل بشات {platform} الفعلي (@{kickChannelInfo?.username || channelName})
                    </span>
                    {kickChannelInfo?.viewerCount ? (
                      <div className="text-[11px] font-bold text-slate-500 mt-0.5">
                        <Flame className="inline h-3 w-3 text-[#D6452D] ml-0.5" />
                        {kickChannelInfo.viewerCount.toLocaleString('ar-SA')} مشاهد في البث الآن
                      </div>
                    ) : null}
                  </div>
                </div>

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
                      <Trophy className="h-5 w-5 text-[#EAB308]" />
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
                  <div className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#53FC18]/15 border border-[#151B26]/20 px-4 py-2 text-xs font-bold text-[#0A6656]">
                    <span className="h-2 w-2 rounded-full bg-[#53FC18] animate-ping" />
                    <span>بانتظار الإجابة من شات {platform} المباشر... أول من يكتبها يُلتقط اسمه فوراً!</span>
                  </div>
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
                    className="btn-mint rounded-xl px-4 py-2.5 text-xs font-black disabled:opacity-50"
                  >
                    نقطة للمذيع / فريق ١
                  </button>
                  <button
                    type="button"
                    onClick={simulateViewerWin}
                    disabled={Boolean(winnerBanner)}
                    className="btn-ghost-arena rounded-xl px-4 py-2.5 text-xs font-black disabled:opacity-50"
                    title="لتجربة التقاط الفائز يدوياً"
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
                <button
                  type="button"
                  onClick={() => setAutoBotActive((v) => !v)}
                  className="hover:text-[#151B26] transition"
                >
                  رسائل محاكاة تجريبية: {autoBotActive ? 'مفعّلة 🟢' : 'متوقفة (الشات الحقيقي مفعّل) ⚪'}
                </button>
                <button
                  type="button"
                  onClick={handleDisconnect}
                  className="text-[#D6452D] font-black hover:underline"
                >
                  إنهاء البث
                </button>
              </div>
            </div>

            {/* Live Chat Sidebar */}
            <div className="lg:col-span-4 flex h-[520px] flex-col rounded-3xl poster-card overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#151B26]/15 bg-[#151B26] text-white px-4 py-3">
                <div className="flex items-center gap-2 text-xs font-black">
                  <Users className="h-4 w-4 text-[#53FC18]" />
                  <span>شات {platform} الفعلي</span>
                </div>
                <span className="text-[11px] font-black text-[#53FC18] inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-[#53FC18] animate-pulse" />
                  رصد حي ✓
                </span>
              </div>

              <div className="relative flex-1 overflow-hidden">
                <div
                  ref={chatContainerRef}
                  onScroll={handleChatScroll}
                  className="h-full overflow-y-auto p-4 space-y-2.5 text-xs bg-[#F7F4ED] overscroll-contain [overflow-anchor:none]"
                >
                  {chatMessages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center p-4 text-slate-500 font-bold space-y-2">
                      <Radio className="h-6 w-6 text-[#0D7C66] animate-pulse" />
                      <div>بانتظار رسائل المشاهدين في شات {platform}...</div>
                      <div className="text-[11px] text-slate-400">
                        اكتب في شات البث على Kick لتراها هنا فوراً!
                      </div>
                    </div>
                  ) : (
                    chatMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`rounded-xl px-3 py-2 font-medium transition ${
                          msg.isWinner
                            ? 'border-2 border-[#0D7C66] bg-[#C4EFE0] text-[#151B26] shadow-[2px_2px_0px_#0D7C66]'
                            : 'bg-white border border-[#151B26]/10 text-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 mb-0.5">
                          <span
                            className="font-black text-xs"
                            style={{ color: msg.color || '#0D7C66' }}
                          >
                            {msg.user}
                          </span>
                          {msg.platform === 'Kick' && (
                            <span className="rounded bg-[#151B26] text-[#53FC18] px-1 py-0.2 text-[9px] font-black uppercase">
                              Kick
                            </span>
                          )}
                        </div>

                        <div className="text-slate-800 break-words leading-relaxed">{msg.text}</div>

                        {msg.isWinner && (
                          <div className="mt-1 inline-flex items-center gap-1 rounded bg-[#0D7C66] px-2 py-0.5 text-[10px] font-black text-white">
                            <CheckCircle2 className="h-3 w-3" />
                            أسرع جواب صحيح في الشات!
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>

                {isScrolledUp && (
                  <button
                    type="button"
                    onClick={scrollToBottom}
                    className="absolute bottom-2.5 left-1/2 -translate-x-1/2 rounded-full border border-[#151B26] bg-[#0D7C66] text-white px-3 py-1 text-[11px] font-black shadow-[2px_2px_0px_#151B26] flex items-center gap-1.5 animate-bounce hover:bg-[#0A6656] transition z-10"
                  >
                    <span>رسائل جديدة بالأسفل</span>
                    <span>↓</span>
                  </button>
                )}
              </div>

              <form onSubmit={submitChatMessage} className="border-t border-[#151B26]/15 p-3 flex gap-2 bg-white">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="جرّب كتابة جواب كمشاهد لاختبار الالتقاط..."
                  className="flex-1 rounded-xl border border-[#151B26]/30 bg-[#F7F4ED] px-3 py-2 text-xs font-bold text-[#151B26] placeholder:text-slate-400 focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0D7C66] text-white border border-[#151B26] hover:bg-[#0A6656] transition"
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
                دليل ربط شات البث الفعلي (Kick & Twitch)
              </h3>
              <button type="button" onClick={() => setGuideOpen(false)} className="text-slate-500 hover:text-[#151B26]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <ol className="space-y-3 text-xs sm:text-sm font-medium leading-relaxed text-slate-700 list-decimal list-inside">
              <li>
                اختر لعبة البث: <strong className="text-[#151B26]">تحدّي اللوحة</strong> أو{' '}
                <strong className="text-[#151B26]">سباق المسار</strong>.
              </li>
              <li>
                اختر منصة <strong className="text-[#151B26]">Kick</strong> (أو Twitch) واكتب اسم قناتك (مثال:{' '}
                <code className="bg-slate-100 px-1 py-0.5 rounded text-[#0D7C66] font-bold">sxb</code>).
              </li>
              <li>
                اضغط <strong className="text-[#151B26]">«بدء الاتصال الفعلي»</strong> — سيتم الربط التلقائي بسيرفرات Pusher الخاصة بـ Kick.
              </li>
              <li>
                كل رسالة يكتبها متابعوك في البث ستظهر على الشاشة فوراً، وأول من يطابق جوابه السؤال يُعلن اسمه وتُحسب له النقاط تلقائياً!
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="mt-6 w-full btn-mint rounded-xl py-2.5 text-xs font-black"
            >
              فهمت، جاهز للبث!
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
