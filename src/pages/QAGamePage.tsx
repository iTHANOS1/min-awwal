import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Check,
  Sparkles,
  Shuffle,
  Clock,
  Pause,
  Play,
  RotateCcw,
  Eye,
  Lightbulb,
  Zap,
  RefreshCw,
  Trophy,
  ArrowLeft,
  ArrowRight,
  Search,
  Plus,
  Minus,
  SlidersHorizontal,
  Camera,
  CheckCircle2,
  XCircle,
  X,
  ShieldCheck,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { CatalogCoverArt } from '../components/CatalogCoverArt';
import { resolveAssetUrl } from '../utils/assetUrl';
import {
  ALL_CATALOGS,
  CATALOG_COLLECTIONS,
  TOTAL_REAL_QUESTIONS,
  drawFreshQuestionsForCatalog,
  countUnseenInCatalog,
  getAllExcludedQAIds,
  type CatalogCollection,
  type CatalogQuestion,
  type MinAwwalCatalog,
} from '../data/catalogs';
import { useApp, type SavedQARound } from '../context/AppContext';
import { clearTabState, loadTabState, saveTabState } from '../utils/tabSession';

export const QAGamePage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialQaTab = useMemo(() => {
    const saved = loadTabState<any>('qa_session_v1');
    if (!saved) return null;
    const resumeId = searchParams.get('resume') || '';
    const catalogsParam = searchParams.get('catalogs') || '';
    const singleCatalog = searchParams.get('catalog') || '';
    const matchesUrl =
      (!resumeId || saved.roundId === resumeId) &&
      (!catalogsParam || saved.catalogsParam === catalogsParam) &&
      (!singleCatalog || saved.singleCatalog === singleCatalog);
    return matchesUrl ? saved : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const {
    customQAQuestions,
    savedRounds,
    saveRound,
    spendCredits,
    seenQAIds,
    markQASeen,
    resetSeenQA,
    playTone,
    showToast,
  } = useApp();

  // Phase & setup state (hydrated lazily so refresh never overwrites active state)
  const [phase, setPhase] = useState<'setup' | 'board' | 'question' | 'finished'>(
    () => initialQaTab?.phase || 'setup'
  );
  const [roundId, setRoundId] = useState<string>(() => initialQaTab?.roundId || '');
  // Empty by default — never force user to delete placeholder team names
  const [team1Name, setTeam1Name] = useState<string>(() => initialQaTab?.team1Name || '');
  const [team2Name, setTeam2Name] = useState<string>(() => initialQaTab?.team2Name || '');
  const [selectedCatIds, setSelectedCatIds] = useState<string[]>(() =>
    Array.isArray(initialQaTab?.selectedCatIds) && initialQaTab.selectedCatIds.length > 0
      ? initialQaTab.selectedCatIds
      : [
          'photo-challenge',
          'sa-coffee-kashta',
          'sa-tribes-clans',
          'andalus-caliphates',
          'gulf-football-cup',
          'world-series-netflix',
        ]
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [collectionFilter, setCollectionFilter] = useState<'الكل' | 'بالصور' | CatalogCollection>('الكل');

  // Snapshotted non-repeating board questions for this round: catalogId -> 6 unique questions
  const [boardQuestions, setBoardQuestions] = useState<Record<string, CatalogQuestion[]>>(
    () => initialQaTab?.boardQuestions || {}
  );

  // Board state
  const [team1Score, setTeam1Score] = useState<number>(() => initialQaTab?.team1Score || 0);
  const [team2Score, setTeam2Score] = useState<number>(() => initialQaTab?.team2Score || 0);
  const [currentTurn, setCurrentTurn] = useState<1 | 2>(() => initialQaTab?.currentTurn || 1);
  const [answeredIds, setAnsweredIds] = useState<string[]>(() => initialQaTab?.answeredIds || []);
  const [team1Lifelines, setTeam1Lifelines] = useState<{ double: boolean; swap: boolean; hint: boolean }>(
    () => initialQaTab?.team1Lifelines || { double: true, swap: true, hint: true }
  );
  const [team2Lifelines, setTeam2Lifelines] = useState<{ double: boolean; swap: boolean; hint: boolean }>(
    () => initialQaTab?.team2Lifelines || { double: true, swap: true, hint: true }
  );

  // Manual score adjuster modal state (in case host forgets to award/deduct points)
  const [scoreAdjustOpen, setScoreAdjustOpen] = useState(false);
  const [customDeltaT1, setCustomDeltaT1] = useState('');
  const [customDeltaT2, setCustomDeltaT2] = useState('');

  // Active full-page question arena state
  const [activeQ, setActiveQ] = useState<{ catalog: MinAwwalCatalog; question: CatalogQuestion } | null>(
    () => initialQaTab?.activeQ || null
  );
  const [isDoubleActive, setIsDoubleActive] = useState<boolean>(() => Boolean(initialQaTab?.isDoubleActive));
  const [showHint, setShowHint] = useState<boolean>(() => Boolean(initialQaTab?.showHint));
  const [showAnswer, setShowAnswer] = useState<boolean>(() => Boolean(initialQaTab?.showAnswer));
  const [secondsLeft, setSecondsLeft] = useState<number>(() => initialQaTab?.secondsLeft ?? 60);
  const [maxSeconds, setMaxSeconds] = useState<number>(() => initialQaTab?.maxSeconds ?? 60);
  const [timerRunning, setTimerRunning] = useState<boolean>(() => Boolean(initialQaTab?.timerRunning));

  // Clean display fallbacks if user leaves team inputs blank
  const displayTeam1 = team1Name.trim() || 'الفريق الأول';
  const displayTeam2 = team2Name.trim() || 'الفريق الثاني';

  // STRICT ZERO-REPEAT SET: merges globally seen IDs + EVERY question in ALL saved rounds!
  const excludedQAIds = useMemo(
    () => getAllExcludedQAIds(seenQAIds, savedRounds),
    [seenQAIds, savedRounds]
  );

  // Resume from Saved Round or pre-select catalogs from URL when no tab session active
  useEffect(() => {
    if (initialQaTab && initialQaTab.phase !== 'setup') return;

    const resumeId = searchParams.get('resume');
    const catalogsParam = searchParams.get('catalogs') || '';
    const singleCatalog = searchParams.get('catalog') || '';

    if (resumeId) {
      const found = savedRounds.find((r) => r.id === resumeId && r.type === 'qa') as
        | SavedQARound
        | undefined;
      if (found) {
        setRoundId(found.id);
        setTeam1Name(found.team1Name);
        setTeam2Name(found.team2Name);
        setTeam1Score(found.team1Score);
        setTeam2Score(found.team2Score);
        setSelectedCatIds(found.categoryIds);
        setAnsweredIds(found.answeredIds);
        setCurrentTurn(found.currentTurn);
        setTeam1Lifelines(found.team1Lifelines);
        setTeam2Lifelines(found.team2Lifelines);

        if (found.boardQuestions && Object.keys(found.boardQuestions).length > 0) {
          setBoardQuestions(found.boardQuestions);
        } else {
          const rebuilt: Record<string, CatalogQuestion[]> = {};
          found.categoryIds.forEach((cid) => {
            const cat = ALL_CATALOGS.find((c) => c.id === cid);
            if (cat) rebuilt[cid] = cat.questions.slice(0, 6);
          });
          setBoardQuestions(rebuilt);
        }

        setPhase(found.finished ? 'finished' : 'board');
        showToast('تم استئناف جولتك المحفوظة بدون خصم إضافي!', 'success');
        return;
      }
    }

    if (catalogsParam) {
      const ids = catalogsParam
        .split(',')
        .filter((id) => ALL_CATALOGS.some((c) => c.id === id))
        .slice(0, 6);
      if (ids.length > 0) {
        const filled = [...ids];
        for (const c of ALL_CATALOGS) {
          if (filled.length >= 6) break;
          if (!filled.includes(c.id)) filled.push(c.id);
        }
        setSelectedCatIds(filled);
      }
    } else if (singleCatalog && ALL_CATALOGS.some((c) => c.id === singleCatalog)) {
      setSelectedCatIds((prev) =>
        prev.includes(singleCatalog) ? prev : [singleCatalog, ...prev.slice(0, 5)]
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-persist QA state across refreshes
  useEffect(() => {
    saveTabState('qa_session_v1', {
      catalogsParam: searchParams.get('catalogs') || '',
      singleCatalog: searchParams.get('catalog') || '',
      phase,
      roundId,
      team1Name,
      team2Name,
      selectedCatIds,
      boardQuestions,
      team1Score,
      team2Score,
      currentTurn,
      answeredIds,
      team1Lifelines,
      team2Lifelines,
      activeQ,
      isDoubleActive,
      showHint,
      showAnswer,
      secondsLeft,
      maxSeconds,
      timerRunning,
    });
  }, [
    searchParams,
    phase,
    roundId,
    team1Name,
    team2Name,
    selectedCatIds,
    boardQuestions,
    team1Score,
    team2Score,
    currentTurn,
    answeredIds,
    team1Lifelines,
    team2Lifelines,
    activeQ,
    isDoubleActive,
    showHint,
    showAnswer,
    secondsLeft,
    maxSeconds,
    timerRunning,
  ]);

  // Countdown tick on full-page Question screen
  useEffect(() => {
    if (phase !== 'question' || !activeQ || !timerRunning || showAnswer) return;
    if (secondsLeft <= 0) {
      playTone('buzzer');
      setTimerRunning(false);
      return;
    }
    const t = setTimeout(() => {
      if (secondsLeft <= 5) playTone('tick');
      setSecondsLeft((s) => s - 1);
    }, 1000);
    return () => clearTimeout(t);
  }, [phase, activeQ, timerRunning, secondsLeft, showAnswer, playTone]);

  const filteredCatalogs = useMemo(() => {
    return ALL_CATALOGS.filter((c) => {
      if (collectionFilter === 'بالصور') {
        if (!c.hasPhotoQuestions) return false;
      } else if (collectionFilter !== 'الكل' && c.collection !== collectionFilter) {
        return false;
      }
      if (
        searchQuery.trim() &&
        !c.title.includes(searchQuery.trim()) &&
        !c.tagline.includes(searchQuery.trim())
      ) {
        return false;
      }
      return true;
    });
  }, [collectionFilter, searchQuery]);

  const persistRound = (
    nextAnswered: string[],
    t1Score: number,
    t2Score: number,
    nextTurn: 1 | 2,
    t1Life = team1Lifelines,
    t2Life = team2Lifelines,
    finished = false,
    snapBoard = boardQuestions,
    id = roundId
  ) => {
    if (!id) return;
    saveRound({
      id,
      type: 'qa',
      title: `${displayTeam1} ضد ${displayTeam2}`,
      team1Name: displayTeam1,
      team2Name: displayTeam2,
      team1Score: t1Score,
      team2Score: t2Score,
      categoryIds: selectedCatIds,
      boardQuestions: snapBoard,
      answeredIds: nextAnswered,
      currentTurn: nextTurn,
      team1Lifelines: t1Life,
      team2Lifelines: t2Life,
      updatedAt: new Date().toLocaleString('ar-SA'),
      finished,
    });
  };

  // Manual Score Adjustment (quick +/- or direct exact set)
  const adjustTeamScore = (team: 1 | 2, delta: number) => {
    if (delta === 0) return;
    const nextT1 = team === 1 ? Math.max(0, team1Score + delta) : team1Score;
    const nextT2 = team === 2 ? Math.max(0, team2Score + delta) : team2Score;
    setTeam1Score(nextT1);
    setTeam2Score(nextT2);
    playTone(delta > 0 ? 'correct' : 'click');
    persistRound(answeredIds, nextT1, nextT2, currentTurn);
    const tName = team === 1 ? displayTeam1 : displayTeam2;
    showToast(
      `تعديل يدوي: ${delta > 0 ? `+${delta}` : delta} نقطة لفريق «${tName}» (الرصيد: ${
        team === 1 ? nextT1 : nextT2
      })`,
      'info'
    );
  };

  const applyCustomScoreSet = (team: 1 | 2) => {
    const raw = team === 1 ? customDeltaT1 : customDeltaT2;
    const parsed = Number(raw);
    if (Number.isNaN(parsed) || parsed < 0) {
      showToast('أدخل رقماً صحيحاً للنقاط (٠ أو أكثر).', 'warning');
      return;
    }
    const nextT1 = team === 1 ? Math.round(parsed) : team1Score;
    const nextT2 = team === 2 ? Math.round(parsed) : team2Score;
    setTeam1Score(nextT1);
    setTeam2Score(nextT2);
    if (team === 1) setCustomDeltaT1('');
    else setCustomDeltaT2('');
    playTone('correct');
    persistRound(answeredIds, nextT1, nextT2, currentTurn);
    showToast(
      `تم تحديث نقاط «${team === 1 ? displayTeam1 : displayTeam2}» إلى ${Math.round(parsed)} نقطة.`,
      'success'
    );
  };

  const toggleCatalog = (id: string) => {
    playTone('click');
    setSelectedCatIds((prev) => {
      if (prev.includes(id)) return prev.filter((c) => c !== id);
      if (prev.length >= 6) {
        showToast('اكتمل اختيار ٦ كتالوجات — أزل واحداً لإضافة آخر.', 'warning');
        return prev;
      }
      return [...prev, id];
    });
  };

  const pickRandomSix = () => {
    playTone('buzzer');
    const shuffled = [...ALL_CATALOGS].sort(() => Math.random() - 0.5);
    setSelectedCatIds(shuffled.slice(0, 6).map((c) => c.id));
  };

  const handleStartGame = () => {
    if (selectedCatIds.length !== 6) {
      showToast('اختر ٦ كتالوجات بالضبط لبدء تحدّي اللوحة.', 'warning');
      return;
    }
    const ok = spendCredits(2, 'تحدّي اللوحة (سؤال وجواب)');
    if (!ok) return;

    // STRICT ZERO-REPEAT ENGINE:
    // Excludes BOTH globally seen IDs AND every question allocated in ALL saved rounds!
    const drawnBoard: Record<string, CatalogQuestion[]> = {};
    const all36DrawnIds: string[] = [];
    const runningExcluded = new Set<string>(excludedQAIds);

    for (const cid of selectedCatIds) {
      const cat = ALL_CATALOGS.find((c) => c.id === cid);
      if (!cat) continue;
      const customForCat = customQAQuestions.filter((q) => q.catalogId === cid);
      const pickedSix = drawFreshQuestionsForCatalog(cat, runningExcluded, customForCat);
      drawnBoard[cid] = pickedSix;
      for (const q of pickedSix) {
        runningExcluded.add(q.id);
        all36DrawnIds.push(q.id);
      }
    }

    // Reserve ALL 36 drawn questions IMMEDIATELY so Round 2 has 0% overlap with Round 1
    markQASeen(all36DrawnIds);

    const newId = `qa-${Date.now()}`;
    const freshLife = { double: true, swap: true, hint: true };

    setRoundId(newId);
    setBoardQuestions(drawnBoard);
    setTeam1Score(0);
    setTeam2Score(0);
    setAnsweredIds([]);
    setCurrentTurn(1);
    setTeam1Lifelines(freshLife);
    setTeam2Lifelines({ ...freshLife });
    setPhase('board');
    playTone('correct');

    persistRound([], 0, 0, 1, freshLife, { ...freshLife }, false, drawnBoard, newId);
  };

  const openQuestion = (catalog: MinAwwalCatalog, q: CatalogQuestion) => {
    if (answeredIds.includes(q.id)) return;
    playTone('click');
    markQASeen([q.id]);
    setActiveQ({ catalog, question: q });
    setIsDoubleActive(false);
    setShowHint(false);
    setShowAnswer(false);
    setSecondsLeft(60);
    setMaxSeconds(60);
    setTimerRunning(true);
    setPhase('question');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeTeamLifelines = currentTurn === 1 ? team1Lifelines : team2Lifelines;

  const triggerDouble = () => {
    if (!activeTeamLifelines.double || isDoubleActive) return;
    playTone('buzzer');
    setIsDoubleActive(true);
    if (currentTurn === 1) setTeam1Lifelines((p) => ({ ...p, double: false }));
    else setTeam2Lifelines((p) => ({ ...p, double: false }));
    showToast(`تم تفعيل مضاعفة النقاط (×٢) لصالح ${currentTurn === 1 ? displayTeam1 : displayTeam2}!`, 'success');
  };

  const triggerHint = () => {
    if (!activeTeamLifelines.hint || showHint) return;
    playTone('click');
    setShowHint(true);
    if (currentTurn === 1) setTeam1Lifelines((p) => ({ ...p, hint: false }));
    else setTeam2Lifelines((p) => ({ ...p, hint: false }));
  };

  const triggerSwap = () => {
    if (!activeTeamLifelines.swap || !activeQ) return;
    playTone('buzzer');
    const currentBoardIds = Object.values(boardQuestions)
      .flat()
      .map((q) => q.id);
    const seenSet = new Set<string>([...excludedQAIds, ...currentBoardIds, activeQ.question.id]);

    const sameCatCustom = customQAQuestions.filter((q) => q.catalogId === activeQ.catalog.id);
    const sameCatUnseen = [...sameCatCustom, ...activeQ.catalog.questions].filter(
      (q) => q.points === activeQ.question.points && !seenSet.has(q.id)
    );
    const otherCatsPool = ALL_CATALOGS.filter((c) => !selectedCatIds.includes(c.id))
      .flatMap((c) => c.questions)
      .filter((q) => q.points === activeQ.question.points && !seenSet.has(q.id));

    const pool = sameCatUnseen.length > 0 ? sameCatUnseen : otherCatsPool;
    const replacement = pool[Math.floor(Math.random() * pool.length)];
    if (replacement) {
      markQASeen([replacement.id]);
      setActiveQ({
        catalog: activeQ.catalog,
        question: { ...replacement, id: activeQ.question.id },
      });
      setShowHint(false);
      setShowAnswer(false);
      setSecondsLeft(60);
      setMaxSeconds(60);
      setTimerRunning(true);
      if (currentTurn === 1) setTeam1Lifelines((p) => ({ ...p, swap: false }));
      else setTeam2Lifelines((p) => ({ ...p, swap: false }));
      showToast('تم استبدال السؤال بسؤال جديد لم يسبق ظهوره!', 'info');
    } else {
      showToast('لا توجد أسئلة بديلة متبقية حالياً لهذه الفئة.', 'warning');
    }
  };

  const resolveQuestion = (awardedTo: 0 | 1 | 2) => {
    if (!activeQ) return;
    const pts = activeQ.question.points * (isDoubleActive ? 2 : 1);
    const nextT1 = awardedTo === 1 ? team1Score + pts : team1Score;
    const nextT2 = awardedTo === 2 ? team2Score + pts : team2Score;
    const nextAnswered = [...answeredIds, activeQ.question.id];
    const nextTurn: 1 | 2 = currentTurn === 1 ? 2 : 1;

    if (awardedTo === 0) {
      playTone('wrong');
      showToast('انتقل الدور بدون تسجيل نقاط.', 'info');
    } else {
      playTone('correct');
      showToast(
        `+${pts} نقطة لصالح فريق «${awardedTo === 1 ? displayTeam1 : displayTeam2}»!`,
        'success'
      );
    }

    setTeam1Score(nextT1);
    setTeam2Score(nextT2);
    setAnsweredIds(nextAnswered);
    setCurrentTurn(nextTurn);
    setActiveQ(null);

    const totalQuestions = selectedCatIds.length * 6;
    const isDone = nextAnswered.length >= totalQuestions;
    persistRound(nextAnswered, nextT1, nextT2, nextTurn, team1Lifelines, team2Lifelines, isDone);

    if (isDone) {
      playTone('win');
      setPhase('finished');
    } else {
      setPhase('board');
    }
  };

  const activeCatalogs = useMemo(
    () =>
      selectedCatIds
        .map((id) => ALL_CATALOGS.find((c) => c.id === id))
        .filter((c): c is MinAwwalCatalog => Boolean(c)),
    [selectedCatIds]
  );

  const photoCatalogsCount = useMemo(
    () => ALL_CATALOGS.filter((c) => c.hasPhotoQuestions).length,
    []
  );

  // ================= 1. SETUP SCREEN (49 Visual Real-Photo Catalogs) =================
  if (phase === 'setup') {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar variant="game" />

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 pt-7 pb-28">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-lg border-[1.5px] border-[#151B26] bg-[#C4EFE0] px-3 py-1 text-xs font-black text-[#151B26]">
                <Sparkles className="h-3.5 w-3.5 text-[#0D7C66]" />
                تحدّي اللوحة · {ALL_CATALOGS.length} كتالوجاً ({TOTAL_REAL_QUESTIONS + customQAQuestions.length} سؤالاً بدون تكرار)
              </span>
              <h1 className="mt-2.5 font-display text-3xl sm:text-4xl font-black text-[#151B26]">
                اختر <span className="text-[#D6452D]">٦ كتالوجات</span> لجولتك
              </h1>
              <p className="mt-1 text-sm font-medium text-slate-600">
                محرّك منع التكرار مرتبط تلقائياً بسجلك وبـ «جولاتي المحفوظة» — صفر تكرار في كل جولة جديدة!
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={pickRandomSix}
                className="btn-ghost-arena inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black"
              >
                <Shuffle className="h-4 w-4 text-[#0D7C66]" />
                قرعة ٦ كتالوجات
              </button>
              {seenQAIds.length > 0 && (
                <button
                  type="button"
                  onClick={resetSeenQA}
                  className="btn-ghost-arena inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-black text-slate-700"
                  title="إعادة تصفير سجل الأسئلة التي ظهرت سابقاً"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  تصفير المقروء ({seenQAIds.length})
                </button>
              )}
            </div>
          </div>

          {/* Zero-Repeat Saved-Rounds Protection Status Banner */}
          {excludedQAIds.size > 0 && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-[1.5px] border-[#151B26] bg-[#E6F7F2] px-4 py-3 text-xs font-bold text-[#151B26]">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#0D7C66] shrink-0" />
                <span>
                  حماية منع التكرار مفعّلة: تم استبعاد{' '}
                  <strong className="text-[#0D7C66]">{excludedQAIds.size} سؤالاً</strong>{' '}
                  ظهرت سابقاً أو محفوظة في «جولاتي المحفوظة» تلقائياً من الجولة الجديدة.
                </span>
              </div>
              <Link to="/mygames" className="font-black text-[#0D7C66] hover:underline">
                عرض جولاتي المحفوظة ←
              </Link>
            </div>
          )}

          {/* Teams Row (Empty inputs by default — zero forced pre-filled names!) */}
          <div className="grid grid-cols-1 md:grid-cols-11 items-center gap-4 mb-7">
            <div className="md:col-span-5 rounded-2xl poster-card p-4 sm:p-5">
              <label className="flex items-center justify-between text-xs font-black text-[#151B26] mb-2">
                <span>اسم الفريق الأول (اختياري)</span>
                <span className="rounded-md border-[1.5px] border-[#151B26] bg-[#C4EFE0] px-2 py-0.5 text-[#151B26]">
                  الفريق ١
                </span>
              </label>
              <input
                type="text"
                value={team1Name}
                onChange={(e) => setTeam1Name(e.target.value)}
                placeholder="مثال: الصقور"
                className="w-full rounded-xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] px-4 py-3 text-base font-black text-[#151B26] placeholder:text-slate-400 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="md:col-span-1 text-center font-display font-black text-2xl text-[#D6452D]">
              VS
            </div>

            <div className="md:col-span-5 rounded-2xl poster-card p-4 sm:p-5">
              <label className="flex items-center justify-between text-xs font-black text-[#151B26] mb-2">
                <span>اسم الفريق الثاني (اختياري)</span>
                <span className="rounded-md border-[1.5px] border-[#151B26] bg-[#D6452D] px-2 py-0.5 text-white">
                  الفريق ٢
                </span>
              </label>
              <input
                type="text"
                value={team2Name}
                onChange={(e) => setTeam2Name(e.target.value)}
                placeholder="مثال: النشامى"
                className="w-full rounded-xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] px-4 py-3 text-base font-black text-[#151B26] placeholder:text-slate-400 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {/* Search, Photo Filter & 8 Collection Filters */}
          <div className="rounded-2xl poster-card p-4 mb-6 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`ابحث ضمن ${ALL_CATALOGS.length} كتالوجاً (صور، قبائل، الأندلس، مسلسلات، عطور، دوري روشن...)`}
                  className="w-full rounded-xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] pr-10 pl-4 py-2.5 text-xs sm:text-sm font-bold text-[#151B26] placeholder:text-slate-500 focus:bg-white focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="badge-mint rounded-xl border-[1.5px] px-3.5 py-1.5 text-xs font-black">
                  المختار: {selectedCatIds.length} / ٦ كتالوجات
                </div>
                {selectedCatIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      playTone('click');
                      setSelectedCatIds([]);
                      showToast('تم إلغاء تحديد جميع الكتالوجات — اختر ٦ كتالوجات على ذوقك!', 'info');
                    }}
                    className="btn-coral interactive-pill inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-black animate-pill-pop"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>إلغاء تحديد الكل</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => {
                  playTone('click');
                  setCollectionFilter('الكل');
                }}
                className={`interactive-pill shrink-0 rounded-xl border-[1.5px] border-[#1E1730] px-3.5 py-1.5 text-xs font-black transition ${
                  collectionFilter === 'الكل'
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
                  setCollectionFilter('بالصور');
                }}
                className={`interactive-pill shrink-0 inline-flex items-center gap-1.5 rounded-xl border-[1.5px] border-[#1E1730] px-3.5 py-1.5 text-xs font-black transition ${
                  collectionFilter === 'بالصور'
                    ? 'bg-[#0D7C66] text-white shadow-[2px_2px_0px_#1E1730]'
                    : 'badge-mint hover:opacity-90'
                }`}
              >
                <Camera className="h-3.5 w-3.5" />
                أسئلة بالصور ({photoCatalogsCount})
              </button>
              {CATALOG_COLLECTIONS.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => {
                    playTone('click');
                    setCollectionFilter(col);
                  }}
                  className={`interactive-pill shrink-0 rounded-xl border-[1.5px] border-[#1E1730] px-3.5 py-1.5 text-xs font-extrabold transition ${
                    collectionFilter === col
                      ? 'bg-[#D6452D] text-white shadow-[2px_2px_0px_#1E1730]'
                      : 'bg-[#E3DCF0] dark:bg-[#241D38] text-[#1A1526] dark:text-[#F3EFFA] hover:bg-[#DDD6FE] dark:hover:bg-[#31284B]'
                  }`}
                >
                  {col}
                </button>
              ))}
            </div>
          </div>

          {/* 63 Real-Photo Interactive Catalog Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {filteredCatalogs.map((cat) => {
              const selected = selectedCatIds.includes(cat.id);
              const customCount = customQAQuestions.filter((q) => q.catalogId === cat.id).length;
              const unseenCount =
                countUnseenInCatalog(cat, excludedQAIds) +
                customQAQuestions.filter(
                  (q) => q.catalogId === cat.id && !excludedQAIds.has(q.id)
                ).length;

              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => toggleCatalog(cat.id)}
                  className={`group interactive-card relative flex flex-col overflow-hidden rounded-2xl border-2 border-[#1E1730] bg-[#EDE8F5] dark:bg-[#1B162A] text-right ${
                    selected
                      ? 'selected-catalog-card'
                      : 'shadow-[4px_4px_0px_#1E1730] dark:shadow-[4px_4px_0px_#090610]'
                  }`}
                >
                  <span
                    className={`absolute top-2.5 left-2.5 z-20 flex h-7 w-7 items-center justify-center rounded-xl border-[1.5px] border-[#1E1730] transition shadow-[2px_2px_0px_#1E1730] ${
                      selected
                        ? 'bg-[#10D9A3] text-[#0B1E1A] animate-pill-pop'
                        : 'badge-surface text-transparent'
                    }`}
                  >
                    <Check className="h-4 w-4 stroke-[3]" />
                  </span>

                  <div className="absolute top-2.5 right-2.5 z-20 flex flex-col items-end gap-1">
                    <span className="badge-surface rounded-lg border px-2 py-0.5 text-[10px] font-black">
                      {unseenCount > 0 ? `${unseenCount} سؤال جديد` : 'تحديث تلقائي'}
                    </span>
                    {cat.hasPhotoQuestions && (
                      <span className="badge-photo inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-black">
                        <Camera className="h-2.5 w-2.5" />
                        أسئلة بالصور
                      </span>
                    )}
                  </div>

                  <div className="card-sheen w-full border-b-[1.5px] border-[#1E1730]">
                    <CatalogCoverArt
                      catalogId={cat.id}
                      accentFrom={cat.accentFrom}
                      accentTo={cat.accentTo}
                      title={cat.title}
                      className="h-32 sm:h-36"
                    />
                  </div>

                  <div className="p-3.5 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between text-[10px] font-bold text-slate-500">
                        <span>{cat.collection}</span>
                        {customCount > 0 && (
                          <span className="text-[#0D7C66] dark:text-[#6EE7B7] font-black">
                            +{customCount} مضاف
                          </span>
                        )}
                      </div>
                      <h3 className="mt-0.5 text-sm font-black text-[#1A1526] group-hover:text-[#5B21B6] dark:group-hover:text-[#C4B5FD] transition line-clamp-1">
                        {cat.title}
                      </h3>
                      <p className="mt-0.5 text-[11px] font-medium text-slate-600 line-clamp-1">
                        {cat.tagline}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </main>

        {/* Sticky Bottom Launch Bar */}
        <div className="fixed bottom-0 inset-x-0 z-30 border-t-2 border-[#151B26] bg-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6 py-3.5">
            <div>
              <div className="text-sm font-black text-[#151B26]">
                {selectedCatIds.length} من ٦ كتالوجات مختارة · ٣٦ سؤالاً جديداً غير متكرر
              </div>
              <div className="text-xs font-medium text-slate-600">
                يُحجز كل سؤال تلقائياً مع «جولاتي المحفوظة» لضمان عدم تكراره أبداً في الجولات القادمة
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {selectedCatIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    playTone('click');
                    setSelectedCatIds([]);
                    showToast('تم مسح جميع الكتالوجات المحددة.', 'info');
                  }}
                  className="btn-ghost-arena interactive-pill inline-flex items-center gap-1.5 rounded-xl px-4 py-3 text-xs font-black"
                >
                  <X className="h-3.5 w-3.5 text-[#D6452D]" />
                  <span>إلغاء تحديد الكل</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleStartGame}
                disabled={selectedCatIds.length !== 6}
                className="btn-mint interactive-pill inline-flex items-center gap-2 rounded-xl px-7 py-3 text-sm font-black"
              >
                <span>انطلاق تحدّي اللوحة</span>
                <ArrowLeft className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ================= 2. FULL-PAGE IN-PAGE QUESTION STAGE (WITH REAL PHOTO SUPPORT!) =================
  if (phase === 'question' && activeQ) {
    const activePoints = activeQ.question.points * (isDoubleActive ? 2 : 1);
    const pct = Math.max(0, Math.min(100, (secondsLeft / maxSeconds) * 100));

    return (
      <div className="min-h-screen flex flex-col">
        <Navbar variant="game" />

        {/* Live Progress Bar Across Full Width */}
        <div className="h-2.5 w-full bg-[#E5DFD2] border-b-[1.5px] border-[#151B26]">
          <div
            className="h-full transition-all duration-1000"
            style={{
              width: `${pct}%`,
              backgroundColor:
                secondsLeft <= 10 ? '#D6452D' : secondsLeft <= 20 ? '#D97706' : '#0D7C66',
            }}
          />
        </div>

        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-between px-4 sm:px-8 py-6 sm:py-8 animate-pop-in">
          {/* Top Stage Control Strip */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl poster-card p-4">
            <div className="flex items-center gap-3.5">
              <button
                type="button"
                onClick={() => {
                  setTimerRunning(false);
                  setPhase('board');
                }}
                className="btn-ghost-arena inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black"
              >
                <ArrowRight className="h-4 w-4" />
                الرجوع للوحة
              </button>

              <div className="hidden sm:block h-12 w-20 overflow-hidden rounded-xl border-[1.5px] border-[#151B26] shrink-0">
                <CatalogCoverArt
                  catalogId={activeQ.catalog.id}
                  accentFrom={activeQ.catalog.accentFrom}
                  accentTo={activeQ.catalog.accentTo}
                  title={activeQ.catalog.title}
                  className="h-full"
                />
              </div>

              <div>
                <div className="text-xs font-bold text-slate-600">{activeQ.catalog.title}</div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2">
                  <span className="rounded-lg border-[1.5px] border-[#151B26] bg-[#C4EFE0] px-3 py-0.5 font-display text-sm font-black text-[#151B26]">
                    {activePoints} نقطة ·{' '}
                    {activeQ.question.points === 600
                      ? 'صعب 🔥'
                      : activeQ.question.points === 400
                      ? 'متوسط'
                      : 'سهل'}{' '}
                    {isDoubleActive && '· مضاعفة ×٢!'}
                  </span>
                  <span className="text-xs font-black text-[#D6452D]">
                    دور: {currentTurn === 1 ? displayTeam1 : displayTeam2}
                  </span>
                </div>
              </div>
            </div>

            {/* Big Readable Timer Controls */}
            <div className="flex items-center gap-2">
              <div
                className={`flex items-center gap-2 rounded-xl border-[1.5px] border-[#151B26] px-4 py-2 font-display text-xl font-black shadow-[3px_3px_0px_#151B26] ${
                  secondsLeft <= 10
                    ? 'bg-[#D6452D] text-white animate-pulse'
                    : 'bg-[#F7F4ED] text-[#151B26]'
                }`}
              >
                <Clock className="h-5 w-5" />
                <span>{secondsLeft} ث</span>
              </div>
              <button
                type="button"
                onClick={() => setTimerRunning((v) => !v)}
                className="btn-ghost-arena flex h-11 w-11 items-center justify-center rounded-xl"
                title={timerRunning ? 'إيقاف مؤقت' : 'استئناف'}
              >
                {timerRunning ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSecondsLeft((s) => s + 15);
                  setMaxSeconds((m) => Math.max(m, secondsLeft + 15));
                }}
                className="btn-mint flex h-11 items-center gap-1 rounded-xl px-3 text-xs font-black"
                title="إضافة ١٥ ثانية"
              >
                <Plus className="h-3.5 w-3.5" />
                ١٥ث
              </button>
              <button
                type="button"
                onClick={() => {
                  setSecondsLeft(60);
                  setMaxSeconds(60);
                  setTimerRunning(true);
                }}
                className="btn-ghost-arena flex h-11 w-11 items-center justify-center rounded-xl"
                title="إعادة المؤقت"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Giant Center Broadcast Stage */}
          <div className="my-6 flex-1 flex flex-col items-center justify-center rounded-3xl border-2 border-[#151B26] bg-white p-6 sm:p-10 text-center shadow-[8px_8px_0px_#151B26]">
            {/* REAL PHOTO DISPLAY WHEN QUESTION HAS AN IMAGE */}
            {activeQ.question.imageUrl && (
              <div className="mb-6 w-full max-w-2xl">
                <div className="mb-2 inline-flex items-center gap-1.5 rounded-lg border-[1.5px] border-[#151B26] bg-[#C4EFE0] px-3 py-1 text-xs font-black text-[#151B26]">
                  <Camera className="h-3.5 w-3.5 text-[#0D7C66]" />
                  <span>سؤال بصورة — ركّز في التفاصيل!</span>
                </div>
                <div className="overflow-hidden rounded-2xl border-2 border-[#151B26] bg-[#151B26] shadow-[5px_5px_0px_#151B26]">
                  <img
                    src={resolveAssetUrl(activeQ.question.imageUrl)}
                    alt="صورة السؤال"
                    className="mx-auto max-h-[300px] sm:max-h-[360px] w-full object-cover"
                  />
                </div>
              </div>
            )}

            <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-black leading-[1.5] text-[#151B26] max-w-4xl">
              {activeQ.question.question}
            </h1>

            {/* Power Cards (before reveal) */}
            {!showAnswer && (
              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={triggerDouble}
                  disabled={!activeTeamLifelines.double || isDoubleActive}
                  className="inline-flex items-center gap-2 rounded-xl border-[1.5px] border-[#151B26] bg-[#FEF3C7] px-5 py-3 text-xs sm:text-sm font-black text-[#151B26] shadow-[3px_3px_0px_#151B26] hover:-translate-y-0.5 disabled:opacity-30 transition"
                >
                  <Zap className="h-4 w-4 text-[#B45309]" />
                  مضاعفة النقاط ×٢
                </button>
                <button
                  type="button"
                  onClick={triggerHint}
                  disabled={!activeTeamLifelines.hint || showHint || !activeQ.question.hint}
                  className="inline-flex items-center gap-2 rounded-xl border-[1.5px] border-[#151B26] bg-[#C4EFE0] px-5 py-3 text-xs sm:text-sm font-black text-[#151B26] shadow-[3px_3px_0px_#151B26] hover:-translate-y-0.5 disabled:opacity-30 transition"
                >
                  <Lightbulb className="h-4 w-4 text-[#0D7C66]" />
                  تلميح ذكي
                </button>
                <button
                  type="button"
                  onClick={triggerSwap}
                  disabled={!activeTeamLifelines.swap}
                  className="inline-flex items-center gap-2 rounded-xl border-[1.5px] border-[#151B26] bg-[#151B26] px-5 py-3 text-xs sm:text-sm font-black text-white shadow-[3px_3px_0px_#0D7C66] hover:-translate-y-0.5 disabled:opacity-30 transition"
                >
                  <RefreshCw className="h-4 w-4" />
                  تبديل السؤال
                </button>
              </div>
            )}

            {/* Hint Display */}
            {showHint && activeQ.question.hint && (
              <div className="mt-6 max-w-2xl rounded-2xl border-[1.5px] border-[#151B26] bg-[#FEF3DC] px-6 py-4 text-sm sm:text-base font-black text-[#151B26] shadow-[4px_4px_0px_#151B26] animate-pop-in">
                💡 تلميح: {activeQ.question.hint}
              </div>
            )}

            {/* Answer Reveal OR Big Reveal CTA */}
            {!showAnswer ? (
              <div className="mt-9">
                <button
                  type="button"
                  onClick={() => {
                    playTone('click');
                    setShowAnswer(true);
                    setTimerRunning(false);
                  }}
                  className="btn-mint inline-flex items-center gap-2.5 rounded-2xl px-12 py-4 text-base sm:text-lg font-black"
                >
                  <Eye className="h-5 w-5" />
                  <span>كشف الإجابة الصحيحة</span>
                </button>
              </div>
            ) : (
              <div className="mt-8 w-full max-w-3xl space-y-6 animate-pop-in">
                {/* Giant Answer Display */}
                <div className="rounded-3xl border-2 border-[#151B26] bg-[#C4EFE0] px-6 py-6 shadow-[5px_5px_0px_#151B26]">
                  <div className="text-xs font-black uppercase tracking-wider text-[#0D7C66]">
                    الإجابة الصحيحة
                  </div>
                  <div className="mt-2 font-display text-3xl sm:text-4xl lg:text-5xl font-black text-[#151B26]">
                    {activeQ.question.answer}
                  </div>
                </div>

                {/* Clear Tactile Split Award Cards */}
                <div>
                  <div className="text-sm font-black text-[#151B26] mb-3">
                    اختر الفريق الفائز بنقاط هذا السؤال:
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <button
                      type="button"
                      onClick={() => resolveQuestion(1)}
                      className="group rounded-2xl border-2 border-[#151B26] bg-[#E6F7F2] p-5 text-right shadow-[4px_4px_0px_#151B26] transition-all hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-[#0D7C66]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-2 font-display text-xl sm:text-2xl font-black text-[#151B26] group-hover:text-white">
                          <CheckCircle2 className="h-6 w-6 text-[#0D7C66] group-hover:text-white" />
                          {displayTeam1}
                        </span>
                        <span className="rounded-xl border-[1.5px] border-[#151B26] bg-[#0D7C66] group-hover:bg-white group-hover:text-[#151B26] px-3 py-1 font-display text-lg font-black text-white">
                          +{activePoints}
                        </span>
                      </div>
                      <div className="mt-2 text-xs font-extrabold text-slate-700 group-hover:text-white/90">
                        الرصيد الحالي: {team1Score} ← سيصبح{' '}
                        <strong className="text-[#0D7C66] group-hover:text-white">
                          {team1Score + activePoints} نقطة
                        </strong>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => resolveQuestion(2)}
                      className="group rounded-2xl border-2 border-[#151B26] bg-[#FDECE8] p-5 text-right shadow-[4px_4px_0px_#151B26] transition-all hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-[#D6452D]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-2 font-display text-xl sm:text-2xl font-black text-[#151B26] group-hover:text-white">
                          <CheckCircle2 className="h-6 w-6 text-[#D6452D] group-hover:text-white" />
                          {displayTeam2}
                        </span>
                        <span className="rounded-xl border-[1.5px] border-[#151B26] bg-[#D6452D] group-hover:bg-white group-hover:text-[#151B26] px-3 py-1 font-display text-lg font-black text-white">
                          +{activePoints}
                        </span>
                      </div>
                      <div className="mt-2 text-xs font-extrabold text-slate-700 group-hover:text-white/90">
                        الرصيد الحالي: {team2Score} ← سيصبح{' '}
                        <strong className="text-[#D6452D] group-hover:text-white">
                          {team2Score + activePoints} نقطة
                        </strong>
                      </div>
                    </button>
                  </div>

                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={() => resolveQuestion(0)}
                      className="btn-ghost-arena w-full inline-flex items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-black"
                    >
                      <XCircle className="h-4 w-4 text-[#D6452D]" />
                      محد جاوب صح (بدون نقاط — العودة للوحة)
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

  // ================= 3. VICTORY SCREEN =================
  if (phase === 'finished') {
    const winnerText =
      team1Score > team2Score
        ? `🏆 بطل الجلسة: ${displayTeam1}!`
        : team2Score > team1Score
        ? `🏆 بطل الجلسة: ${displayTeam2}!`
        : '🤝 تعادل حماسي بين الفريقين!';

    return (
      <div className="min-h-screen flex flex-col">
        <Navbar variant="game" />
        <main className="mx-auto flex max-w-2xl flex-1 flex-col items-center justify-center px-4 py-14 text-center">
          <div className="w-full rounded-3xl border-2 border-[#151B26] bg-white p-8 sm:p-10 shadow-[8px_8px_0px_#0D7C66] animate-pop-in">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-2xl border-2 border-[#151B26] bg-[#C4EFE0] text-[#0D7C66] shadow-[4px_4px_0px_#151B26]">
              <Trophy className="h-10 w-10" />
            </div>
            <h1 className="mt-6 font-display text-3xl sm:text-4xl font-black text-[#151B26]">
              {winnerText}
            </h1>
            <p className="mt-2 text-sm font-medium text-slate-600">
              انتهت الجولة — لو دخلتوا جولة جديدة حتى بنفس الكتالوجات بتجيكم أسئلة جديدة ١٠٠٪ بدون تكرار!
            </p>

            <div className="mt-8 grid grid-cols-2 gap-4">
              <div className="rounded-2xl border-[1.5px] border-[#151B26] bg-[#E6F7F2] p-5 shadow-[4px_4px_0px_#151B26]">
                <div className="text-sm font-black text-[#151B26]">{displayTeam1}</div>
                <div className="mt-2 font-display text-4xl font-black text-[#0D7C66]">
                  {team1Score}
                </div>
              </div>

              <div className="rounded-2xl border-[1.5px] border-[#151B26] bg-[#FDECE8] p-5 shadow-[4px_4px_0px_#151B26]">
                <div className="text-sm font-black text-[#151B26]">{displayTeam2}</div>
                <div className="mt-2 font-display text-4xl font-black text-[#D6452D]">
                  {team2Score}
                </div>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  clearTabState('qa_session_v1');
                  setPhase('setup');
                }}
                className="btn-mint rounded-xl px-6 py-3 text-sm font-black"
              >
                جولة جديدة (بأسئلة جديدة)
              </button>
              <Link to="/arena" className="btn-ghost-arena rounded-xl px-6 py-3 text-sm font-black">
                العودة لساحة الألعاب
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // ================= 4. LIVE 6-CATALOG REAL-PHOTO BOARD WITH MANUAL SCORE ADJUSTMENT =================
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar variant="game" />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 py-5">
        {/* Live Calm-Editorial Scoreboard + Direct +/- Manual Adjustment */}
        <section className="grid grid-cols-1 md:grid-cols-12 items-stretch gap-3.5 mb-6">
          {/* Team 1 Card */}
          <div
            onClick={() => setCurrentTurn(1)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && setCurrentTurn(1)}
            className={`md:col-span-5 cursor-pointer rounded-2xl border-[1.5px] border-[#151B26] p-4 transition-all ${
              currentTurn === 1
                ? 'bg-[#C4EFE0] shadow-[5px_5px_0px_#151B26] -translate-y-0.5'
                : 'bg-white shadow-[3px_3px_0px_#151B26] opacity-90 hover:opacity-100'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-base sm:text-lg font-black text-[#151B26]">{displayTeam1}</span>
                  {currentTurn === 1 && (
                    <span className="rounded-lg border border-[#151B26] bg-[#151B26] px-2.5 py-0.5 text-[10px] font-black text-[#C4EFE0]">
                      دوركم الآن
                    </span>
                  )}
                </div>
                <div className="mt-2 flex items-center gap-1.5 text-[11px]">
                  <span className={`rounded-md border border-[#151B26] px-2 py-0.5 font-black ${team1Lifelines.double ? 'bg-[#FEF3C7] text-[#151B26]' : 'bg-black/5 text-slate-400 line-through'}`}>×٢</span>
                  <span className={`rounded-md border border-[#151B26] px-2 py-0.5 font-black ${team1Lifelines.hint ? 'bg-white text-[#151B26]' : 'bg-black/5 text-slate-400 line-through'}`}>تلميح</span>
                  <span className={`rounded-md border border-[#151B26] px-2 py-0.5 font-black ${team1Lifelines.swap ? 'bg-[#0D7C66] text-white' : 'bg-black/5 text-slate-400 line-through'}`}>تبديل</span>
                </div>
              </div>

              <div className="flex flex-col items-end gap-1.5">
                <div className="font-display text-4xl font-black text-[#0D7C66]">
                  {team1Score}
                </div>
                {/* Quick Manual +/-200 Adjustment */}
                <div
                  className="flex items-center gap-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => adjustTeamScore(1, -200)}
                    title="خصم ٢٠٠ نقطة يدوياً"
                    className="inline-flex items-center gap-0.5 rounded-lg border border-[#151B26] bg-white px-2 py-0.5 text-[10px] font-black text-[#D6452D] hover:bg-[#FDECE8] transition"
                  >
                    <Minus className="h-2.5 w-2.5" />
                    ٢٠٠
                  </button>
                  <button
                    type="button"
                    onClick={() => adjustTeamScore(1, 200)}
                    title="إضافة ٢٠٠ نقطة يدوياً"
                    className="inline-flex items-center gap-0.5 rounded-lg border border-[#151B26] bg-white px-2 py-0.5 text-[10px] font-black text-[#0D7C66] hover:bg-[#E6F7F2] transition"
                  >
                    <Plus className="h-2.5 w-2.5" />
                    ٢٠٠
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Center Control Hub (Remaining + Manual Score Edit Modal + Finish) */}
          <div className="md:col-span-2 flex flex-row md:flex-col items-center justify-between md:justify-center gap-2 rounded-2xl border-[1.5px] border-[#151B26] bg-white p-3 text-center shadow-[4px_4px_0px_#151B26]">
            <div>
              <div className="text-[11px] font-bold text-slate-500">المتبقي</div>
              <div className="text-lg font-black text-[#151B26]">
                {activeCatalogs.length * 6 - answeredIds.length} / {activeCatalogs.length * 6}
              </div>
            </div>

            <div className="flex md:flex-col gap-1.5 w-auto md:w-full">
              <button
                type="button"
                onClick={() => setScoreAdjustOpen(true)}
                className="inline-flex items-center justify-center gap-1 rounded-lg border-[1.5px] border-[#151B26] bg-[#E6F7F2] px-2.5 py-1.5 text-[11px] font-black text-[#0D7C66] hover:bg-[#C4EFE0] transition"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                تعديل النقاط
              </button>
              <button
                type="button"
                onClick={() => {
                  playTone('win');
                  persistRound(answeredIds, team1Score, team2Score, currentTurn, team1Lifelines, team2Lifelines, true);
                  setPhase('finished');
                }}
                className="rounded-lg border-[1.5px] border-[#151B26] bg-[#F7F4ED] px-2.5 py-1.5 text-[11px] font-black text-[#151B26] hover:bg-[#D6452D] hover:text-white transition"
              >
                إنهاء الجولة
              </button>
            </div>
          </div>

          {/* Team 2 Card */}
          <div
            onClick={() => setCurrentTurn(2)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && setCurrentTurn(2)}
            className={`md:col-span-5 cursor-pointer rounded-2xl border-[1.5px] border-[#151B26] p-4 transition-all ${
              currentTurn === 2
                ? 'bg-[#FDECE8] shadow-[5px_5px_0px_#D6452D] -translate-y-0.5'
                : 'bg-white shadow-[3px_3px_0px_#151B26] opacity-90 hover:opacity-100'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-base sm:text-lg font-black text-[#151B26]">{displayTeam2}</span>
                  {currentTurn === 2 && (
                    <span className="rounded-lg border border-[#151B26] bg-[#D6452D] px-2.5 py-0.5 text-[10px] font-black text-white">
                      دوركم الآن
                    </span>
                  )}
                </div>
                <div className="mt-2 flex items-center gap-1.5 text-[11px]">
                  <span className={`rounded-md border border-[#151B26] px-2 py-0.5 font-black ${team2Lifelines.double ? 'bg-[#FEF3C7] text-[#151B26]' : 'bg-black/5 text-slate-400 line-through'}`}>×٢</span>
                  <span className={`rounded-md border border-[#151B26] px-2 py-0.5 font-black ${team2Lifelines.hint ? 'bg-white text-[#151B26]' : 'bg-black/5 text-slate-400 line-through'}`}>تلميح</span>
                  <span className={`rounded-md border border-[#151B26] px-2 py-0.5 font-black ${team2Lifelines.swap ? 'bg-[#D6452D] text-white' : 'bg-black/5 text-slate-400 line-through'}`}>تبديل</span>
                </div>
              </div>

              <div className="flex flex-col items-end gap-1.5">
                <div className="font-display text-4xl font-black text-[#D6452D]">
                  {team2Score}
                </div>
                {/* Quick Manual +/-200 Adjustment */}
                <div
                  className="flex items-center gap-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => adjustTeamScore(2, -200)}
                    title="خصم ٢٠٠ نقطة يدوياً"
                    className="inline-flex items-center gap-0.5 rounded-lg border border-[#151B26] bg-white px-2 py-0.5 text-[10px] font-black text-[#D6452D] hover:bg-[#FDECE8] transition"
                  >
                    <Minus className="h-2.5 w-2.5" />
                    ٢٠٠
                  </button>
                  <button
                    type="button"
                    onClick={() => adjustTeamScore(2, 200)}
                    title="إضافة ٢٠٠ نقطة يدوياً"
                    className="inline-flex items-center gap-0.5 rounded-lg border border-[#151B26] bg-white px-2 py-0.5 text-[10px] font-black text-[#0D7C66] hover:bg-[#E6F7F2] transition"
                  >
                    <Plus className="h-2.5 w-2.5" />
                    ٢٠٠
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 6 Real-Photo Poster Catalog Cards Board (Calm Eye-Friendly Point Tiles) */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {activeCatalogs.map((cat) => {
            const catQs = boardQuestions[cat.id] || cat.questions.slice(0, 6);
            const rightCol = catQs.filter((q) => q.slot === 0).sort((a, b) => a.points - b.points);
            const leftCol = catQs.filter((q) => q.slot === 1).sort((a, b) => a.points - b.points);

            return (
              <div
                key={cat.id}
                className="group overflow-hidden rounded-3xl border-2 border-[#151B26] bg-white shadow-[5px_5px_0px_#151B26] flex flex-col"
              >
                {/* Real Photograph Header */}
                <div className="relative border-b-[1.5px] border-[#151B26]">
                  <CatalogCoverArt
                    catalogId={cat.id}
                    accentFrom={cat.accentFrom}
                    accentTo={cat.accentTo}
                    title={cat.title}
                    className="h-32"
                  />
                  <div className="absolute bottom-2.5 inset-x-3 flex items-center justify-between gap-2">
                    <h3 className="font-display text-base sm:text-lg font-black text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] line-clamp-1">
                      {cat.title}
                    </h3>
                    <span className="shrink-0 rounded-lg border border-[#151B26] bg-white/95 px-2 py-0.5 text-[10px] font-black text-[#151B26]">
                      {cat.hasPhotoQuestions ? '📸 بالصور' : cat.collection}
                    </span>
                  </div>
                </div>

                {/* 2x3 Tactile Calm-Tinted Point Tiles */}
                <div className="grid grid-cols-2 gap-2.5 p-3.5 bg-[#F7F4ED]">
                  {[0, 1, 2].map((rowIdx) => {
                    const qRight = rightCol[rowIdx];
                    const qLeft = leftCol[rowIdx];
                    return (
                      <React.Fragment key={rowIdx}>
                        {[qRight, qLeft].map((q) => {
                          if (!q) return null;
                          const done = answeredIds.includes(q.id);
                          return (
                            <button
                              key={q.id}
                              type="button"
                              disabled={done}
                              onClick={() => openQuestion(cat, q)}
                              className={`relative rounded-xl border-[1.5px] border-[#151B26] py-3 font-display text-xl font-black transition-all ${
                                done
                                  ? 'bg-[#E5DFD2] text-slate-400 border-slate-300 line-through cursor-not-allowed'
                                  : q.points === 600
                                  ? 'bg-[#FDECE8] text-[#B8331D] shadow-[3px_3px_0px_#151B26] hover:bg-[#D6452D] hover:text-white hover:-translate-y-0.5'
                                  : q.points === 400
                                  ? 'bg-[#FEF3DC] text-[#92400E] shadow-[3px_3px_0px_#151B26] hover:bg-[#D97706] hover:text-white hover:-translate-y-0.5'
                                  : 'bg-[#E6F7F2] text-[#0D7C66] shadow-[3px_3px_0px_#151B26] hover:bg-[#0D7C66] hover:text-white hover:-translate-y-0.5'
                              }`}
                            >
                              {done ? (
                                '✓'
                              ) : (
                                <span className="flex flex-col items-center justify-center leading-tight">
                                  <span className="inline-flex items-center justify-center gap-1">
                                    <span>{q.points}</span>
                                    {q.imageUrl && (
                                      <Camera className="h-3.5 w-3.5 opacity-80" />
                                    )}
                                  </span>
                                  <span className="text-[10px] font-extrabold opacity-80">
                                    {q.points === 600 ? 'صعب' : q.points === 400 ? 'متوسط' : 'سهل'}
                                  </span>
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </section>
      </main>

      {/* Manual Score Correction Modal */}
      {scoreAdjustOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#151B26]/65 p-4 backdrop-blur-sm"
          onClick={() => setScoreAdjustOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-3xl border-2 border-[#151B26] bg-white p-6 shadow-[8px_8px_0px_#0D7C66] animate-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-display text-xl font-black text-[#151B26]">
                  تعديل النقاط يدوياً
                </h3>
                <p className="text-xs font-medium text-slate-600">
                  نسيت تضيف نقاط أو صار خطأ؟ صحّح رصيد أي فريق فوراً ويُحفظ تلقائياً في الجولة.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setScoreAdjustOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] text-[#151B26]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Team 1 Manual Editor */}
              <div className="rounded-2xl border-[1.5px] border-[#151B26] bg-[#E6F7F2] p-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-black text-[#151B26]">{displayTeam1}</span>
                  <span className="font-display text-2xl font-black text-[#0D7C66]">
                    {team1Score} نقطة
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {[-600, -400, -200, -100, 100, 200, 400, 600].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => adjustTeamScore(1, d)}
                      className={`rounded-lg border border-[#151B26] px-2.5 py-1 text-xs font-black transition ${
                        d > 0
                          ? 'bg-white text-[#0D7C66] hover:bg-[#0D7C66] hover:text-white'
                          : 'bg-white text-[#D6452D] hover:bg-[#D6452D] hover:text-white'
                      }`}
                    >
                      {d > 0 ? `+${d}` : d}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    value={customDeltaT1}
                    onChange={(e) => setCustomDeltaT1(e.target.value)}
                    placeholder="أو اكتب الرصيد الصحيح مباشرة..."
                    className="flex-1 rounded-xl border-[1.5px] border-[#151B26] bg-white px-3 py-2 text-xs font-bold text-[#151B26] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => applyCustomScoreSet(1)}
                    className="btn-mint rounded-xl px-4 py-2 text-xs font-black"
                  >
                    تعيين
                  </button>
                </div>
              </div>

              {/* Team 2 Manual Editor */}
              <div className="rounded-2xl border-[1.5px] border-[#151B26] bg-[#FDECE8] p-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-black text-[#151B26]">{displayTeam2}</span>
                  <span className="font-display text-2xl font-black text-[#D6452D]">
                    {team2Score} نقطة
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {[-600, -400, -200, -100, 100, 200, 400, 600].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => adjustTeamScore(2, d)}
                      className={`rounded-lg border border-[#151B26] px-2.5 py-1 text-xs font-black transition ${
                        d > 0
                          ? 'bg-white text-[#0D7C66] hover:bg-[#0D7C66] hover:text-white'
                          : 'bg-white text-[#D6452D] hover:bg-[#D6452D] hover:text-white'
                      }`}
                    >
                      {d > 0 ? `+${d}` : d}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    value={customDeltaT2}
                    onChange={(e) => setCustomDeltaT2(e.target.value)}
                    placeholder="أو اكتب الرصيد الصحيح مباشرة..."
                    className="flex-1 rounded-xl border-[1.5px] border-[#151B26] bg-white px-3 py-2 text-xs font-bold text-[#151B26] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => applyCustomScoreSet(2)}
                    className="btn-coral rounded-xl px-4 py-2 text-xs font-black"
                  >
                    تعيين
                  </button>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setScoreAdjustOpen(false)}
              className="mt-5 w-full btn-ink rounded-xl py-3 text-sm font-black"
            >
              إغلاق والعودة للوحة
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
