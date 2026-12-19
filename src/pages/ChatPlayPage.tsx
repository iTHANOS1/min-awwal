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
  Pause,
  RotateCcw,
  SkipForward,
  Wifi,
  Eye,
  Clock,
  Shuffle,
  Loader2,
  Flame,
  Grid,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { resolveAssetUrl } from '../utils/assetUrl';
import { Footer } from '../components/Footer';
import { QABoardArt, LettersHexArt } from '../components/GameCardArt';
import { ALL_CATALOGS, TOTAL_REAL_QUESTIONS } from '../data/catalogs';
import { LETTER_QUESTIONS_BANK, ARABIC_BOARD_LETTERS, type LetterQuestion } from '../data/lettersQuestions';
import { useApp } from '../context/AppContext';
import { clearTabState, loadTabState, saveTabState } from '../utils/tabSession';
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

// Pointy-top interlocking 7x7 SVG honeycomb geometry with connecting perimeter borders
const HEX_R = 46;
const HEX_W = Math.sqrt(3) * HEX_R; // ~79.674
const HEX_DY = 1.5 * HEX_R; // 69
const BOARD_PAD_X = 52;
const BOARD_PAD_Y = 58;
const BOARD_VB_W = Math.ceil(BOARD_PAD_X + 7 * HEX_W + 14); // 624
const BOARD_VB_H = Math.ceil(BOARD_PAD_Y * 2 + 6 * HEX_DY); // 530

function gridHexCenter(gridRow: number, gridCol: number): { cx: number; cy: number } {
  const shift = gridRow % 2 === 0 ? HEX_W / 2 : 0;
  return {
    cx: BOARD_PAD_X + gridCol * HEX_W + shift,
    cy: BOARD_PAD_Y + gridRow * HEX_DY,
  };
}

function hexVerts(cx: number, cy: number, r: number): [number, number][] {
  const hw = (Math.sqrt(3) * r) / 2;
  return [
    [cx, cy - r],
    [cx + hw, cy - r / 2],
    [cx + hw, cy + r / 2],
    [cx, cy + r],
    [cx - hw, cy + r / 2],
    [cx - hw, cy - r / 2],
  ];
}

function pts(coords: [number, number][]): string {
  return coords.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
}

function getHexNeighbors(idx: number): number[] {
  const r = Math.floor(idx / 5);
  const c = idx % 5;
  const deltas =
    r % 2 === 0
      ? [[0, -1], [0, 1], [-1, -1], [-1, 0], [1, -1], [1, 0]]
      : [[0, -1], [0, 1], [-1, 0], [-1, 1], [1, 0], [1, 1]];
  const res: number[] = [];
  for (const [dr, dc] of deltas) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr >= 0 && nr < 5 && nc >= 0 && nc < 5) res.push(nr * 5 + nc);
  }
  return res;
}

function findPathForAxis(owners: (0 | 1 | 2)[], team: 1 | 2, axis: 'vertical' | 'horizontal'): number[] | null {
  const starts: number[] = [];
  const isGoal = (idx: number) =>
    axis === 'vertical' ? Math.floor(idx / 5) === 4 : idx % 5 === 4;

  for (let i = 0; i < 25; i++) {
    if (owners[i] !== team) continue;
    if ((axis === 'vertical' && Math.floor(i / 5) === 0) || (axis === 'horizontal' && i % 5 === 0)) {
      starts.push(i);
    }
  }

  const visited = new Set<number>(starts);
  const parent = new Map<number, number | null>();
  const queue: number[] = [];
  for (const s of starts) {
    parent.set(s, null);
    queue.push(s);
  }

  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (isGoal(curr)) {
      const path: number[] = [];
      let node: number | null = curr;
      while (node !== null) {
        path.push(node);
        node = parent.get(node) ?? null;
      }
      return path;
    }
    for (const nb of getHexNeighbors(curr)) {
      if (owners[nb] === team && !visited.has(nb)) {
        visited.add(nb);
        parent.set(nb, curr);
        queue.push(nb);
      }
    }
  }
  return null;
}

function shortestStepsForAxis(
  owners: (0 | 1 | 2)[],
  team: 1 | 2,
  axis: 'vertical' | 'horizontal'
): number {
  const dist = Array(25).fill(Infinity);
  const deque: number[] = [];

  for (let i = 0; i < 25; i++) {
    const isStart = axis === 'vertical' ? Math.floor(i / 5) === 0 : i % 5 === 0;
    if (!isStart) continue;
    if (owners[i] === team) {
      dist[i] = 0;
      deque.unshift(i);
    } else if (owners[i] === 0) {
      dist[i] = 1;
      deque.push(i);
    }
  }

  while (deque.length > 0) {
    const u = deque.shift()!;
    const d = dist[u];
    const isGoal = axis === 'vertical' ? Math.floor(u / 5) === 4 : u % 5 === 4;
    if (isGoal) return d;

    for (const v of getHexNeighbors(u)) {
      if (owners[v] !== 0 && owners[v] !== team) continue;
      const w = owners[v] === team ? 0 : 1;
      if (d + w < dist[v]) {
        dist[v] = d + w;
        if (w === 0) deque.unshift(v);
        else deque.push(v);
      }
    }
  }
  return Infinity;
}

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

  // Read persisted tab session synchronously so StrictMode never resets or overwrites it
  const initialChatTab = useMemo(() => loadTabState<any>('chat_play_v1'), []);

  const [guideOpen, setGuideOpen] = useState(false);
  const [selectedGame, setSelectedGame] = useState<'none' | 'qa' | 'letters'>(
    () => initialChatTab?.selectedGame || 'none'
  );
  const [selectedCatalogFilter, setSelectedCatalogFilter] = useState<string>(
    () => initialChatTab?.selectedCatalogFilter || 'all'
  );
  const [platform, setPlatform] = useState<StreamPlatform>(
    () => initialChatTab?.platform || 'Kick'
  );
  const [channelName, setChannelName] = useState(
    () => (typeof initialChatTab?.channelName === 'string' ? initialChatTab.channelName : '')
  );
  const [kickChannelInfo, setKickChannelInfo] = useState<KickChannelInfo | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [mode, setMode] = useState<ChatMode>(() => initialChatTab?.mode || 'streamer-vs-chat');
  const [connected, setConnected] = useState(() => Boolean(initialChatTab?.connected));
  const [connectionStatusText, setConnectionStatusText] = useState(() =>
    initialChatTab?.connected && initialChatTab?.channelName
      ? `استمرار الجلسة (@${initialChatTab.channelName})`
      : ''
  );

  const [shuffleSeed, setShuffleSeed] = useState<number>(
    () => (typeof initialChatTab?.shuffleSeed === 'number' ? initialChatTab.shuffleSeed : 1)
  );
  const [questionIdx, setQuestionIdx] = useState<number>(
    () => (typeof initialChatTab?.questionIdx === 'number' ? initialChatTab.questionIdx : 0)
  );
  const [streamerScore, setStreamerScore] = useState<number>(
    () => (typeof initialChatTab?.streamerScore === 'number' ? initialChatTab.streamerScore : 0)
  );
  const [chatScore, setChatScore] = useState<number>(
    () => (typeof initialChatTab?.chatScore === 'number' ? initialChatTab.chatScore : 0)
  );
  const [winnerBanner, setWinnerBanner] = useState<string | null>(null);
  const [answerRevealed, setAnswerRevealed] = useState<boolean>(false);

  // Timer controls
  const [timerDefaultDuration, setTimerDefaultDuration] = useState<number>(
    () => (typeof initialChatTab?.timerDefaultDuration === 'number' ? initialChatTab.timerDefaultDuration : 30)
  );
  const [isTimerPaused, setIsTimerPaused] = useState<boolean>(false);
  const [questionTimer, setQuestionTimer] = useState<number>(
    () => (typeof initialChatTab?.questionTimer === 'number' ? initialChatTab.questionTimer : 30)
  );

  // Letters Honeycomb Mode state
  const [boardLetters, setBoardLetters] = useState<string[]>(() => {
    if (Array.isArray(initialChatTab?.boardLetters) && initialChatTab.boardLetters.length === 25) {
      return initialChatTab.boardLetters;
    }
    return [...ARABIC_BOARD_LETTERS].sort(() => Math.random() - 0.5).slice(0, 25);
  });
  const [letterOwners, setLetterOwners] = useState<(0 | 1 | 2)[]>(() => {
    if (Array.isArray(initialChatTab?.letterOwners) && initialChatTab.letterOwners.length === 25) {
      return initialChatTab.letterOwners;
    }
    return Array(25).fill(0);
  });
  const [activeLetterCell, setActiveLetterCell] = useState<number | null>(
    () => (initialChatTab?.activeLetterCell !== undefined ? initialChatTab.activeLetterCell : null)
  );
  const [activeLetterQuestion, setActiveLetterQuestion] = useState<LetterQuestion | null>(
    () => (initialChatTab?.activeLetterQuestion !== undefined ? initialChatTab.activeLetterQuestion : null)
  );
  const [winningPath, setWinningPath] = useState<number[]>(
    () => (Array.isArray(initialChatTab?.winningPath) ? initialChatTab.winningPath : [])
  );

  const streamerSteps = useMemo(() => shortestStepsForAxis(letterOwners, 1, 'vertical'), [letterOwners]);
  const chatSteps = useMemo(() => shortestStepsForAxis(letterOwners, 2, 'horizontal'), [letterOwners]);

  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<LiveChatMessage[]>([]);
  const [autoBotActive, setAutoBotActive] = useState(false); // المعاينة التجريبية متوقفة افتراضياً عند وجود شات فعلي
  const [isScrolledUp, setIsScrolledUp] = useState(false);
  const isAtBottomRef = useRef(true);

  const chatContainerRef = useRef<HTMLDivElement | null>(null);
  const chatDisconnectRef = useRef<(() => void) | null>(null);
  const activeLetterCellRef = useRef<number | null>(activeLetterCell);
  activeLetterCellRef.current = activeLetterCell;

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

  const activeItem = useMemo(() => {
    if (selectedGame === 'letters') {
      if (!activeLetterQuestion) return null;
      return {
        id: activeLetterQuestion.id,
        badge: `حرف «${activeLetterQuestion.letter}» · ${activeLetterQuestion.catalogTitle}`,
        question: activeLetterQuestion.question,
        answer: activeLetterQuestion.answer,
        points: 200,
      };
    }
    return qaPool[questionIdx % Math.max(1, qaPool.length)];
  }, [selectedGame, activeLetterQuestion, qaPool, questionIdx]);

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
    saveTabState('chat_play_v1', {
      selectedGame,
      selectedCatalogFilter,
      platform,
      channelName,
      mode,
      connected,
      shuffleSeed,
      questionIdx,
      streamerScore,
      chatScore,
      timerDefaultDuration,
      questionTimer,
      boardLetters,
      letterOwners,
      activeLetterCell,
      activeLetterQuestion,
      winningPath,
    });
  }, [
    selectedGame,
    selectedCatalogFilter,
    platform,
    channelName,
    mode,
    connected,
    shuffleSeed,
    questionIdx,
    streamerScore,
    chatScore,
    timerDefaultDuration,
    questionTimer,
    boardLetters,
    letterOwners,
    activeLetterCell,
    activeLetterQuestion,
    winningPath,
  ]);

  useEffect(() => {
    if (
      !connected ||
      winnerBanner ||
      answerRevealed ||
      isTimerPaused ||
      timerDefaultDuration === 0 ||
      questionTimer <= 0
    )
      return;
    const t = setTimeout(() => {
      setQuestionTimer((prev) => {
        if (prev <= 6 && prev > 1) playTone('tick');
        return prev - 1;
      });
    }, 1000);
    return () => clearTimeout(t);
  }, [connected, winnerBanner, answerRevealed, isTimerPaused, timerDefaultDuration, questionTimer, playTone]);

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
      if (activeLetterCellRef.current !== null) {
        const cIdx = activeLetterCellRef.current;
        setLetterOwners((prev) => {
          const next = [...prev];
          next[cIdx] = 2;
          const path = findPathForAxis(next, 2, 'horizontal');
          if (path) {
            setWinningPath(path);
            showToast('🔥 فوز شات البث بتوصيل مسار أفقي برتقالي متصل!', 'success');
          }
          return next;
        });
      }
      const winBannerText = `⚡ جابها ${msg.user} من أول عبر شات ${msg.platform}! (${cleanMatchText || curActive.answer}) — +${curActive.points} للشات وتلوّنت الخلية بالبرتقالي!`;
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
    clearTabState('chat_play_v1');
    setConnected(false);
    setIsConnecting(false);
    setKickChannelInfo(null);
    setSelectedGame('none');
    setActiveLetterCell(null);
    setActiveLetterQuestion(null);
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
    if (winnerBanner || !activeItem) return;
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

  const awardToStreamer = () => {
    playTone('correct');
    const pts = activeItem?.points || 200;
    setStreamerScore((s) => s + pts);
    if (selectedGame === 'letters' && activeLetterCell !== null) {
      const next = [...letterOwners];
      next[activeLetterCell] = 1;
      setLetterOwners(next);

      const path = findPathForAxis(next, 1, 'vertical');
      if (path) {
        setWinningPath(path);
        playTone('win');
        setWinnerBanner(`🏆 مبروووك للمذيع! اتصل المسار الرأسي الأخضر بالكامل من الأعلى للأسفل واكتسح اللوحة!`);
        showToast('🏆 فوز المذيع بتوصيل المسار الأخضر!', 'success');
      } else {
        setWinnerBanner(`تم احتساب حرف «${activeLetterQuestion?.letter}» و+${pts} لصالح المذيع وتلوّنت الخلية بالأخضر!`);
      }
    } else {
      setWinnerBanner(`تم احتساب +${pts} لصالح ${mode === 'streamer-vs-chat' ? 'المذيع' : 'فريق ١'}!`);
    }
  };

  const awardToChat = (username = 'الشات') => {
    playTone('win');
    const pts = activeItem?.points || 200;
    setChatScore((s) => s + pts);
    if (selectedGame === 'letters' && activeLetterCell !== null) {
      const next = [...letterOwners];
      next[activeLetterCell] = 2;
      setLetterOwners(next);

      const path = findPathForAxis(next, 2, 'horizontal');
      if (path) {
        setWinningPath(path);
        playTone('win');
        setWinnerBanner(`🔥 كفووو للشات! نجح المشاهدون في توصيل مسار أفقي برتقالي متصل من اليمين لليسار!`);
        showToast('🔥 فوز شات البث بتوصيل المسار البرتقالي!', 'success');
      } else {
        setWinnerBanner(`تم احتساب حرف «${activeLetterQuestion?.letter}» و+${pts} لصالح ${username} وتلوّنت الخلية بالبرتقالي!`);
      }
    } else {
      setWinnerBanner(`تم احتساب +${pts} لصالح ${mode === 'streamer-vs-chat' ? 'الشات' : 'فريق ٢'}!`);
    }
  };

  const selectLetterCell = (idx: number) => {
    playTone('click');
    const letter = boardLetters[idx];
    const unseen = LETTER_QUESTIONS_BANK.filter(
      (q) => q.letter === letter && !seenLetterIds.includes(q.id)
    );
    const q =
      unseen.length > 0
        ? unseen[Math.floor(Math.random() * unseen.length)]
        : LETTER_QUESTIONS_BANK.find((q) => q.letter === letter) || LETTER_QUESTIONS_BANK[0];

    markLetterSeen([q.id]);
    setActiveLetterCell(idx);
    setActiveLetterQuestion(q);
    setWinnerBanner(null);
    setAnswerRevealed(false);
    setQuestionTimer(timerDefaultDuration);
    setIsTimerPaused(false);
  };

  const pickRandomLetterCell = () => {
    const unclaimed = letterOwners
      .map((o, idx) => (o === 0 ? idx : -1))
      .filter((idx) => idx !== -1);
    const pool = unclaimed.length > 0 ? unclaimed : Array.from({ length: 25 }, (_, i) => i);
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    selectLetterCell(chosen);
  };

  const shuffleLetterBoard = () => {
    playTone('click');
    setBoardLetters([...ARABIC_BOARD_LETTERS].sort(() => Math.random() - 0.5).slice(0, 25));
    setLetterOwners(Array(25).fill(0));
    setWinningPath([]);
    setActiveLetterCell(null);
    setActiveLetterQuestion(null);
    setWinnerBanner(null);
    setAnswerRevealed(false);
    showToast('تم خلط حروف الخلية وبدء لوحة جديدة!', 'info');
  };

  const switchAlternativeLetterQuestion = () => {
    if (activeLetterCell === null) return;
    playTone('click');
    const letter = boardLetters[activeLetterCell];
    const curId = activeLetterQuestion?.id;
    const alternatives = LETTER_QUESTIONS_BANK.filter(
      (q) => q.letter === letter && q.id !== curId
    );
    const q =
      alternatives.length > 0
        ? alternatives[Math.floor(Math.random() * alternatives.length)]
        : LETTER_QUESTIONS_BANK.find((q) => q.letter === letter) || LETTER_QUESTIONS_BANK[0];

    markLetterSeen([q.id]);
    setActiveLetterQuestion(q);
    setWinnerBanner(null);
    setAnswerRevealed(false);
    setQuestionTimer(timerDefaultDuration);
    setIsTimerPaused(false);
    showToast(`تم تبديل السؤال للحرف «${letter}»!`, 'info');
  };

  const nextQuestion = () => {
    playTone('click');
    setWinnerBanner(null);
    setAnswerRevealed(false);
    setQuestionTimer(timerDefaultDuration);
    setIsTimerPaused(false);
    if (selectedGame === 'letters') {
      setActiveLetterCell(null);
    } else {
      setQuestionIdx((i) => i + 1);
    }
  };

  const streamerLettersCount = letterOwners.filter((o) => o === 1).length;
  const chatLettersCount = letterOwners.filter((o) => o === 2).length;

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
                      src={resolveAssetUrl('/assets/hero-stream-arena.jpg')}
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
                        خلية سداسية تفاعلية
                      </span>
                    </div>
                    <h3 className="mt-2 font-display text-2xl font-black text-[#151B26]">
                      خلية الحروف مع شات Kick
                    </h3>
                    <p className="mt-2 text-sm font-medium text-slate-600">
                      لوحة خلية الحروف السداسية التفاعلية؛ تظهر الخلية كاملة لتختار الحرف وتتحدّى الشات، وتتلوّن خانة كل حرف فوراً للفائز!
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        playTone('click');
                        setSelectedGame('letters');
                        setConnected(false);
                        setActiveLetterCell(null);
                        setActiveLetterQuestion(null);
                      }}
                      className="mt-5 btn-coral w-full rounded-xl py-3 text-sm font-black"
                    >
                      افتح ساحة خلية الحروف للبث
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
                  {selectedGame === 'qa' ? 'تحدّي اللوحة مع الشات الفعلي' : 'خلية الحروف مع الشات الفعلي'}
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
                      ? 'kick.com/username'
                      : platform === 'Twitch'
                      ? 'twitch.tv/username'
                      : '@username'
                  }
                  className="w-full rounded-xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] px-4 py-3 text-sm font-black text-[#151B26] focus:bg-white focus:outline-none placeholder:text-slate-400"
                />
                <div className="mt-2 text-[11px] font-bold text-slate-500">
                  {platform === 'Kick'
                    ? 'اكتب الرابط مثل kick.com/username أو اسم المستخدم فقط'
                    : 'اكتب اسم المستخدم أو رابط القناة مباشرة.'}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-black text-[#151B26] flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-[#0D7C66]" />
                    توقيت مؤقت السؤال في البث
                  </label>
                  <span className="text-[11px] font-bold text-slate-500">
                    {timerDefaultDuration === 0 ? 'مفتوح (بدون توقيت)' : `${timerDefaultDuration} ثانية`}
                  </span>
                </div>
                <div className="grid grid-cols-6 gap-2">
                  {[15, 20, 30, 45, 60, 0].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => {
                        setTimerDefaultDuration(sec);
                        setQuestionTimer(sec);
                      }}
                      className={`rounded-xl border-[1.5px] border-[#151B26] py-2.5 text-xs font-black transition ${
                        timerDefaultDuration === sec
                          ? 'bg-[#0D7C66] text-white shadow-[2px_2px_0px_#151B26]'
                          : 'bg-[#F7F4ED] text-[#151B26] hover:bg-white'
                      }`}
                    >
                      {sec === 0 ? 'مفتوح ∞' : `${sec}ث`}
                    </button>
                  ))}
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

              {selectedGame === 'letters' && activeLetterCell === null ? (
                <div className="rounded-3xl poster-card p-6 sm:p-8 text-center space-y-5 animate-pop-in">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#151B26]/10 pb-4">
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg border border-[#151B26] bg-[#C4EFE0] px-3 py-1 text-xs font-black text-[#0A6656]">
                        خلية الحروف السداسية (٢٥ حرفاً)
                      </span>
                      <span className="text-xs font-bold text-slate-600 hidden sm:inline">
                        اضغط على أي حرف لبدء سؤاله وتحدي الشات!
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={pickRandomLetterCell}
                        className="btn-ghost-arena rounded-xl px-3 py-1.5 text-xs font-black"
                      >
                        🎲 اختيار حرف عشوائي
                      </button>
                      <button
                        type="button"
                        onClick={shuffleLetterBoard}
                        className="rounded-xl border border-[#151B26]/25 bg-[#F7F4ED] px-3 py-1.5 text-xs font-black text-[#151B26] hover:bg-white transition"
                      >
                        <Shuffle className="h-3.5 w-3.5 inline ml-1" />
                        خلط اللوحة
                      </button>
                    </div>
                  </div>

                  {/* Connection Directions & Progress Legend */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl mx-auto">
                    <div className="rounded-2xl border-2 border-[#0D7C66] bg-[#E6F7F2] p-3 text-right">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-xs font-black text-[#0A6656]">
                          <span className="h-3 w-3 rounded-full bg-[#0D7C66]" />
                          المذيع (الأخضر): مسار رأسي ↕
                        </span>
                        <span className="text-xs font-black text-[#0A6656]">
                          {streamerLettersCount} حرف
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] font-bold text-slate-700">
                        {streamerSteps === 0
                          ? '🏆 اتصل المسار واكتمل الفوز!'
                          : streamerSteps === Infinity
                          ? 'المسار مقطوع حالياً'
                          : `متبقي للاتصال: ${streamerSteps} ${streamerSteps === 1 ? 'خلية واحدة' : 'خلايا'} من الأعلى للأسفل`}
                      </div>
                    </div>

                    <div className="rounded-2xl border-2 border-[#D97706] bg-[#FFFBEB] p-3 text-right">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-xs font-black text-[#B45309]">
                          <span className="h-3 w-3 rounded-full bg-[#D97706]" />
                          الشات (البرتقالي): مسار أفقي ↔
                        </span>
                        <span className="text-xs font-black text-[#B45309]">
                          {chatLettersCount} حرف
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] font-bold text-slate-700">
                        {chatSteps === 0
                          ? '🔥 اتصل المسار واكتمل الفوز!'
                          : chatSteps === Infinity
                          ? 'المسار مقطوع حالياً'
                          : `متبقي للاتصال: ${chatSteps} ${chatSteps === 1 ? 'خلية واحدة' : 'خلايا'} من اليمين لليسار`}
                      </div>
                    </div>
                  </div>

                  {/* SVG 7x7 Connected Honeycomb Grid with Perimeter Borders */}
                  <div className="py-2 overflow-x-auto">
                    <svg
                      viewBox={`0 0 ${BOARD_VB_W} ${BOARD_VB_H}`}
                      className="w-full max-w-xl mx-auto h-auto select-none drop-shadow-sm"
                      role="region"
                      aria-label="لوحة خلية الحروف السداسية لساحة البث المباشر"
                    >
                      <defs>
                        <filter id="arenaWinGlow" x="-30%" y="-30%" width="160%" height="160%">
                          <feGaussianBlur stdDeviation="4" result="blur" />
                          <feMerge>
                            <feMergeNode in="blur" />
                            <feMergeNode in="SourceGraphic" />
                          </feMerge>
                        </filter>
                      </defs>

                      {/* 1. PERIMETER BORDER HEXAGONS (Top, Bottom in Green #0D7C66 / Left, Right in Orange #D97706) */}
                      {/* Top Border Row (gridRow = 0, cols 0..5) */}
                      {[0, 1, 2, 3, 4, 5].map((gc) => {
                        const { cx, cy } = gridHexCenter(0, gc);
                        const verts = hexVerts(cx, cy, HEX_R - 1.5);
                        const innerVerts = hexVerts(cx, cy, HEX_R - 7);
                        const isLeftCorner = gc === 0;
                        const isRightCorner = gc === 5;
                        const fillTB = '#0D7C66';
                        const fillLR = '#D97706';

                        if (isLeftCorner || isRightCorner) {
                          const leftHalf = [verts[0], verts[5], verts[4], verts[3]];
                          const rightHalf = [verts[0], verts[1], verts[2], verts[3]];
                          return (
                            <g key={`top-${gc}`}>
                              <polygon
                                points={pts(leftHalf)}
                                fill={isLeftCorner ? fillLR : fillTB}
                                stroke="#151B26"
                                strokeWidth="2.4"
                                strokeLinejoin="round"
                              />
                              <polygon
                                points={pts(rightHalf)}
                                fill={isLeftCorner ? fillTB : fillLR}
                                stroke="#151B26"
                                strokeWidth="2.4"
                                strokeLinejoin="round"
                              />
                              <polygon
                                points={pts(verts)}
                                fill="none"
                                stroke="#151B26"
                                strokeWidth="3"
                                strokeLinejoin="round"
                              />
                            </g>
                          );
                        }

                        return (
                          <g key={`top-${gc}`}>
                            <polygon
                              points={pts(verts)}
                              fill={fillTB}
                              stroke="#151B26"
                              strokeWidth="3"
                              strokeLinejoin="round"
                            />
                            <polygon
                              points={pts(innerVerts)}
                              fill="none"
                              stroke="rgba(255,255,255,0.25)"
                              strokeWidth="1.5"
                            />
                            <path
                              d={`M ${cx - 8} ${cy - 3} L ${cx} ${cy + 6} L ${cx + 8} ${cy - 3}`}
                              fill="none"
                              stroke="rgba(255,255,255,0.75)"
                              strokeWidth="2.8"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </g>
                        );
                      })}

                      {/* Bottom Border Row (gridRow = 6, cols 0..5) */}
                      {[0, 1, 2, 3, 4, 5].map((gc) => {
                        const { cx, cy } = gridHexCenter(6, gc);
                        const verts = hexVerts(cx, cy, HEX_R - 1.5);
                        const innerVerts = hexVerts(cx, cy, HEX_R - 7);
                        const isLeftCorner = gc === 0;
                        const isRightCorner = gc === 5;
                        const fillTB = '#0D7C66';
                        const fillLR = '#D97706';

                        if (isLeftCorner || isRightCorner) {
                          const leftHalf = [verts[0], verts[5], verts[4], verts[3]];
                          const rightHalf = [verts[0], verts[1], verts[2], verts[3]];
                          return (
                            <g key={`bot-${gc}`}>
                              <polygon
                                points={pts(leftHalf)}
                                fill={isLeftCorner ? fillLR : fillTB}
                                stroke="#151B26"
                                strokeWidth="2.4"
                                strokeLinejoin="round"
                              />
                              <polygon
                                points={pts(rightHalf)}
                                fill={isLeftCorner ? fillTB : fillLR}
                                stroke="#151B26"
                                strokeWidth="2.4"
                                strokeLinejoin="round"
                              />
                              <polygon
                                points={pts(verts)}
                                fill="none"
                                stroke="#151B26"
                                strokeWidth="3"
                                strokeLinejoin="round"
                              />
                            </g>
                          );
                        }

                        return (
                          <g key={`bot-${gc}`}>
                            <polygon
                              points={pts(verts)}
                              fill={fillTB}
                              stroke="#151B26"
                              strokeWidth="3"
                              strokeLinejoin="round"
                            />
                            <polygon
                              points={pts(innerVerts)}
                              fill="none"
                              stroke="rgba(255,255,255,0.25)"
                              strokeWidth="1.5"
                            />
                            <path
                              d={`M ${cx - 8} ${cy + 3} L ${cx} ${cy - 6} L ${cx + 8} ${cy + 3}`}
                              fill="none"
                              stroke="rgba(255,255,255,0.75)"
                              strokeWidth="2.8"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </g>
                        );
                      })}

                      {/* Left & Right Border Columns (gridRow = 1..5, gridCol = 0 and 6) */}
                      {[1, 2, 3, 4, 5].map((gr) =>
                        [0, 6].map((gc) => {
                          const { cx, cy } = gridHexCenter(gr, gc);
                          const verts = hexVerts(cx, cy, HEX_R - 1.5);
                          const innerVerts = hexVerts(cx, cy, HEX_R - 7);
                          const fillLR = '#D97706';
                          const isLeft = gc === 0;
                          return (
                            <g key={`side-${gr}-${gc}`}>
                              <polygon
                                points={pts(verts)}
                                fill={fillLR}
                                stroke="#151B26"
                                strokeWidth="3"
                                strokeLinejoin="round"
                              />
                              <polygon
                                points={pts(innerVerts)}
                                fill="none"
                                stroke="rgba(255,255,255,0.25)"
                                strokeWidth="1.5"
                              />
                              <path
                                d={
                                  isLeft
                                    ? `M ${cx - 3} ${cy - 8} L ${cx + 6} ${cy} L ${cx - 3} ${cy + 8}`
                                    : `M ${cx + 3} ${cy - 8} L ${cx - 6} ${cy} L ${cx + 3} ${cy + 8}`
                                }
                                fill="none"
                                stroke="rgba(255,255,255,0.75)"
                                strokeWidth="2.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </g>
                          );
                        })
                      )}

                      {/* 2. PLAYABLE 5x5 ARABIC LETTER HEXAGONS (Interlocking into borders!) */}
                      {[0, 1, 2, 3, 4].map((r) =>
                        [0, 1, 2, 3, 4].map((c) => {
                          const idx = r * 5 + c;
                          const letter = boardLetters[idx] || 'أ';
                          const owner = letterOwners[idx];
                          const isWinCell = winningPath.includes(idx);
                          const { cx, cy } = gridHexCenter(r + 1, c + 1);
                          const verts = hexVerts(cx, cy, HEX_R - 1.5);
                          const innerVerts = hexVerts(cx, cy, HEX_R - 6.5);

                          const fill =
                            owner === 1
                              ? '#0D7C66'
                              : owner === 2
                              ? '#D97706'
                              : '#F7F4ED';
                          const textFill = owner === 0 ? '#151B26' : '#FFFFFF';
                          const strokeCol = isWinCell ? '#FBBF24' : '#151B26';

                          return (
                            <g
                              key={`arena-hex-${idx}`}
                              onClick={() => selectLetterCell(idx)}
                              className="cursor-pointer transition-transform duration-150 hover:opacity-90"
                              role="button"
                              tabIndex={0}
                              aria-label={`خلية حرف ${letter}`}
                              filter={isWinCell ? 'url(#arenaWinGlow)' : undefined}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  selectLetterCell(idx);
                                }
                              }}
                            >
                              <polygon
                                points={pts(verts)}
                                fill={fill}
                                stroke={strokeCol}
                                strokeWidth={isWinCell ? '4' : '2.8'}
                                strokeLinejoin="round"
                              />
                              {owner !== 0 && (
                                <polygon
                                  points={pts(innerVerts)}
                                  fill="none"
                                  stroke="rgba(255, 255, 255, 0.45)"
                                  strokeWidth="1.5"
                                />
                              )}
                              <text
                                x={cx}
                                y={cy + 8}
                                textAnchor="middle"
                                fill={textFill}
                                fontSize="26"
                                fontWeight="900"
                                fontFamily="sans-serif"
                                className="pointer-events-none select-none"
                              >
                                {letter}
                              </text>
                              {owner === 1 && (
                                <circle cx={cx} cy={cy - 18} r="3.5" fill="#53FC18" />
                              )}
                              {owner === 2 && (
                                <circle cx={cx} cy={cy - 18} r="3.5" fill="#FEF08A" />
                              )}
                            </g>
                          );
                        })
                      )}
                    </svg>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#53FC18]/15 border border-[#151B26]/20 px-4 py-2.5 text-xs font-bold text-[#0A6656]">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-[#53FC18] animate-ping" />
                      <span>قاعدة الاتصال: المذيع يربط المسار الرأسي الأخضر ↕ والشات يربط المسار الأفقي البرتقالي ↔</span>
                    </div>
                    <span className="text-[#151B26] font-black">
                      اضغط أي حرف لطرح سؤاله!
                    </span>
                  </div>
                </div>
              ) : activeItem ? (
                <div className="rounded-3xl poster-card p-6 sm:p-9 text-center animate-pop-in">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <div className="flex items-center gap-2">
                      {selectedGame === 'letters' && (
                        <button
                          type="button"
                          onClick={() => {
                            playTone('click');
                            setActiveLetterCell(null);
                          }}
                          className="rounded-xl border border-[#151B26] bg-[#F7F4ED] px-3 py-1 text-xs font-black text-[#151B26] hover:bg-white transition flex items-center gap-1.5"
                          title="عرض لوحة الخلية السداسية"
                        >
                          <Grid className="h-3.5 w-3.5 text-[#0D7C66]" />
                          <span>لوحة الخلية</span>
                        </button>
                      )}
                      <span className="inline-block rounded-lg border border-[#151B26] bg-[#C4EFE0] px-3.5 py-1 text-xs font-black text-[#0A6656]">
                        {activeItem.badge}
                      </span>
                    </div>

                    {/* Timer with live streamer controls */}
                    <div className="flex items-center gap-1.5 bg-[#F7F4ED] border border-[#151B26] rounded-xl px-2.5 py-1 shadow-sm">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-black transition ${
                          questionTimer <= 5 && timerDefaultDuration > 0
                            ? 'bg-[#D6452D] text-white animate-pulse'
                            : isTimerPaused
                            ? 'bg-amber-100 text-amber-900'
                            : 'text-[#151B26]'
                        }`}
                      >
                        <Clock className="h-3.5 w-3.5" />
                        {timerDefaultDuration === 0 ? 'مفتوح ∞' : `${questionTimer}ث`}
                      </span>

                      {timerDefaultDuration > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() => setIsTimerPaused((p) => !p)}
                            title={isTimerPaused ? 'استئناف الوقت' : 'إيقاف الوقت مؤقتاً'}
                            className="p-1 rounded-md border border-[#151B26]/30 bg-white hover:bg-slate-100 text-[#151B26]"
                          >
                            {isTimerPaused ? <Play className="h-3 w-3 text-[#0D7C66]" /> : <Pause className="h-3 w-3 text-amber-600" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => setQuestionTimer((t) => t + 10)}
                            title="إضافة ١٠ ثوانٍ"
                            className="px-1.5 py-0.5 rounded-md border border-[#151B26]/30 bg-white hover:bg-slate-100 text-[10px] font-black text-[#0D7C66]"
                          >
                            +10ث
                          </button>
                          <button
                            type="button"
                            onClick={() => setQuestionTimer((t) => Math.max(0, t - 5))}
                            title="خصم ٥ ثوانٍ"
                            className="px-1.5 py-0.5 rounded-md border border-[#151B26]/30 bg-white hover:bg-slate-100 text-[10px] font-black text-[#D6452D]"
                          >
                            -5ث
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setQuestionTimer(timerDefaultDuration);
                              setIsTimerPaused(false);
                            }}
                            title="إعادة ضبط المؤقت"
                            className="p-1 rounded-md border border-[#151B26]/30 bg-white hover:bg-slate-100 text-[#151B26]"
                          >
                            <RotateCcw className="h-3 w-3" />
                          </button>
                        </>
                      )}

                      {selectedGame === 'qa' && (
                        <button
                          type="button"
                          onClick={() => {
                            playTone('click');
                            setShuffleSeed((s) => s + 1);
                            setQuestionIdx(0);
                            setWinnerBanner(null);
                            setAnswerRevealed(false);
                            setQuestionTimer(timerDefaultDuration);
                            setIsTimerPaused(false);
                          }}
                          className="rounded-lg border border-[#151B26]/25 bg-white px-2 py-0.5 text-[11px] font-black text-[#151B26] hover:bg-slate-50 transition mr-1"
                        >
                          <Shuffle className="h-3 w-3 inline ml-1" />
                          خلط
                        </button>
                      )}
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
                      onClick={awardToStreamer}
                      disabled={Boolean(winnerBanner)}
                      className="btn-mint rounded-xl px-4 py-2.5 text-xs font-black disabled:opacity-50"
                    >
                      {selectedGame === 'letters' ? 'نقطة وحرف للمذيع' : 'نقطة للمذيع / فريق ١'}
                    </button>
                    <button
                      type="button"
                      onClick={() => awardToChat('الشات')}
                      disabled={Boolean(winnerBanner)}
                      className="btn-ghost-arena rounded-xl px-4 py-2.5 text-xs font-black disabled:opacity-50"
                    >
                      {selectedGame === 'letters' ? 'نقطة وحرف للشات' : 'نقطة للشات / فريق ٢'}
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

                    {selectedGame === 'letters' ? (
                      <>
                        <button
                          type="button"
                          onClick={switchAlternativeLetterQuestion}
                          className="btn-ghost-arena inline-flex items-center gap-1 rounded-xl px-3.5 py-2.5 text-xs font-black"
                          title="عرض سؤال آخر لنفس الحرف"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>سؤال بديل</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            playTone('click');
                            setActiveLetterCell(null);
                            setWinnerBanner(null);
                            setAnswerRevealed(false);
                          }}
                          className="btn-coral inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-black"
                        >
                          <Grid className="h-3.5 w-3.5" />
                          <span>العودة للخلية لاختيار حرف</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={nextQuestion}
                        className="btn-coral inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-black"
                      >
                        <span>السؤال التالي</span>
                        <SkipForward className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ) : null}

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
                <strong className="text-[#151B26]">خلية الحروف السداسية</strong>.
              </li>
              <li>
                اختر منصة <strong className="text-[#151B26]">Kick</strong> (أو Twitch) واكتب اسم قناتك أو رابطها (مثال:{' '}
                <code className="bg-slate-100 px-1 py-0.5 rounded text-[#0D7C66] font-bold">kick.com/username</code>).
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
