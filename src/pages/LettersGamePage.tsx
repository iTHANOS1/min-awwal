import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Check,
  Search,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Palette,
  Clock,
  Eye,
  RefreshCw,
  Trophy,
  Dices,
  X,
  MoveVertical,
  MoveHorizontal,
  FastForward,
  ArrowLeftRight,
  CheckCircle2,
  XCircle,
  SlidersHorizontal,
  Zap,
  Star,
  Plus,
  Shuffle,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { CatalogCoverArt } from '../components/CatalogCoverArt';
import {
  LETTER_CATALOGS,
  LETTER_FILTER_GROUPS,
  LETTER_QUESTIONS_BANK,
  ARABIC_BOARD_LETTERS,
  TEAM_COLOR_PRESETS,
  type LetterCategoryGroup,
  type LetterQuestion,
} from '../data/lettersQuestions';
import { useApp, type SavedLettersRound } from '../context/AppContext';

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

/** 0-1 BFS computing minimum unowned cells needed for `team` to connect across `axis` */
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

// Pointy-top interlocking 7x7 SVG honeycomb geometry
const HEX_R = 46;
const HEX_W = Math.sqrt(3) * HEX_R; // ~79.674
const HEX_DY = 1.5 * HEX_R; // 69
const BOARD_PAD_X = 52;
const BOARD_PAD_Y = 58;
const BOARD_VB_W = Math.ceil(BOARD_PAD_X + 7 * HEX_W + 14);
const BOARD_VB_H = Math.ceil(BOARD_PAD_Y * 2 + 6 * HEX_DY);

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

function pickTwoGoldenCells(): number[] {
  const pool = Array.from({ length: 25 }, (_, i) => i).sort(() => Math.random() - 0.5);
  return pool.slice(0, 2);
}

export const LettersGamePage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const {
    customLetterQuestions,
    savedRounds,
    saveRound,
    spendCredits,
    seenLetterIds,
    markLetterSeen,
    playTone,
    showToast,
  } = useApp();

  // Steps: 1 = Setup, 2 = 49 Catalogs, 3 = Live Board, 4 = Full-Page Question Stage
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [roundId, setRoundId] = useState('');

  // Step 1 — Empty team names by default (never force user to delete placeholders!)
  const [team1Name, setTeam1Name] = useState('');
  const [team2Name, setTeam2Name] = useState('');
  const [team1Axis, setTeam1Axis] = useState<'vertical' | 'horizontal'>('vertical');
  const [freeDirectionMode, setFreeDirectionMode] = useState(false);
  const [team1Color, setTeam1Color] = useState(TEAM_COLOR_PRESETS[0].team1);
  const [team2Color, setTeam2Color] = useState(TEAM_COLOR_PRESETS[0].team2);
  const [showCustomColors, setShowCustomColors] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(true);
  const [primaryTimer, setPrimaryTimer] = useState(60);
  const [stealTimer, setStealTimer] = useState(10);
  const [rulesModalOpen, setRulesModalOpen] = useState(false);

  // Step 2 (All 49 catalogs selected by default)
  const [selectedCatIds, setSelectedCatIds] = useState<string[]>(
    LETTER_CATALOGS.map((c) => c.id)
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'selected' | LetterCategoryGroup>('all');

  // Step 3 Live Board + Manual Cell Correction Mode + Golden Bonus Cells
  const [boardLetters, setBoardLetters] = useState<string[]>([]);
  const [owners, setOwners] = useState<(0 | 1 | 2)[]>(Array(25).fill(0));
  const [goldenCells, setGoldenCells] = useState<number[]>(() => pickTwoGoldenCells());
  const [currentTurn, setCurrentTurn] = useState<1 | 2>(1);
  const [winner, setWinner] = useState<0 | 1 | 2>(0);
  const [winningPath, setWinningPath] = useState<number[]>([]);
  const [drawingFirst, setDrawingFirst] = useState(false);
  const [manualEditMode, setManualEditMode] = useState(false);
  const [editingCellIdx, setEditingCellIdx] = useState<number | null>(null);
  const [teamPowers, setTeamPowers] = useState({
    t1ExtraTime: true,
    t2ExtraTime: true,
  });

  // Step 4 Full-Page Question Arena + Live Speed Buzzer
  const [activeCellIdx, setActiveCellIdx] = useState<number | null>(null);
  const [activeQuestion, setActiveQuestion] = useState<LetterQuestion | null>(null);
  const [timerStage, setTimerStage] = useState<'primary' | 'steal' | 'done'>('primary');
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [showAnswer, setShowAnswer] = useState(false);
  const [buzzedTeam, setBuzzedTeam] = useState<0 | 1 | 2>(0);

  const displayTeam1 = team1Name.trim() || 'الفريق الأول';
  const displayTeam2 = team2Name.trim() || 'الفريق الثاني';
  const team2Axis: 'vertical' | 'horizontal' = team1Axis === 'vertical' ? 'horizontal' : 'vertical';

  const team1StepsToWin = useMemo(() => {
    if (freeDirectionMode) {
      return Math.min(
        shortestStepsForAxis(owners, 1, 'vertical'),
        shortestStepsForAxis(owners, 1, 'horizontal')
      );
    }
    return shortestStepsForAxis(owners, 1, team1Axis);
  }, [owners, freeDirectionMode, team1Axis]);

  const team2StepsToWin = useMemo(() => {
    if (freeDirectionMode) {
      return Math.min(
        shortestStepsForAxis(owners, 2, 'vertical'),
        shortestStepsForAxis(owners, 2, 'horizontal')
      );
    }
    return shortestStepsForAxis(owners, 2, team2Axis);
  }, [owners, freeDirectionMode, team2Axis]);

  const fullLetterBank = useMemo(
    () => [...customLetterQuestions, ...LETTER_QUESTIONS_BANK],
    [customLetterQuestions]
  );

  useEffect(() => {
    const resumeId = searchParams.get('resume');
    if (!resumeId) return;
    const found = savedRounds.find((r) => r.id === resumeId && r.type === 'letters') as
      | SavedLettersRound
      | undefined;
    if (found) {
      setRoundId(found.id);
      setTeam1Name(found.team1Name);
      setTeam2Name(found.team2Name);
      setTeam1Color(found.team1Color);
      setTeam2Color(found.team2Color);
      setPrimaryTimer(found.primaryTimer);
      setStealTimer(found.stealTimer);
      setSelectedCatIds(found.selectedCategoryIds);
      setBoardLetters(found.boardLetters);
      setOwners(found.owners);
      setCurrentTurn(found.currentTurn);
      setWinner(found.winner);
      setStep(3);
      showToast('تم استئناف جولة سباق المسار بنجاح!', 'success');
    }
  }, [searchParams, savedRounds, showToast]);

  useEffect(() => {
    if (step !== 4 || activeCellIdx === null || showAnswer || timerStage === 'done') return;
    if (secondsLeft <= 0) {
      if (timerStage === 'primary') {
        playTone('buzzer');
        setTimerStage('steal');
        setSecondsLeft(stealTimer);
        showToast('انتهى الوقت الأساسي — فرصة الخطف للفريق الآخر الآن ⚡', 'warning');
      } else {
        playTone('wrong');
        setTimerStage('done');
      }
      return;
    }
    const t = setTimeout(() => {
      if (secondsLeft <= 3) playTone('tick');
      setSecondsLeft((s) => s - 1);
    }, 1000);
    return () => clearTimeout(t);
  }, [step, activeCellIdx, showAnswer, timerStage, secondsLeft, stealTimer, playTone, showToast]);

  useEffect(() => {
    if (step !== 4 || showAnswer || buzzedTeam !== 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === '1') {
        playTone('buzzer');
        setBuzzedTeam(1);
        setSecondsLeft(Math.min(12, Math.max(8, stealTimer)));
        showToast(`⚡ ضغط الجرس فريق «${displayTeam1}» أولاً!`, 'info');
      } else if (e.key === '2') {
        playTone('buzzer');
        setBuzzedTeam(2);
        setSecondsLeft(Math.min(12, Math.max(8, stealTimer)));
        showToast(`⚡ ضغط الجرس فريق «${displayTeam2}» أولاً!`, 'info');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [step, showAnswer, buzzedTeam, stealTimer, displayTeam1, displayTeam2, playTone, showToast]);

  const filteredCatalogs = useMemo(() => {
    return LETTER_CATALOGS.filter((cat) => {
      if (searchQuery.trim() && !cat.title.includes(searchQuery.trim())) return false;
      if (activeFilter === 'selected') return selectedCatIds.includes(cat.id);
      if (activeFilter !== 'all') return cat.collection === activeFilter;
      return true;
    });
  }, [searchQuery, activeFilter, selectedCatIds]);

  const selectedStats = useMemo(() => {
    const chosen = LETTER_CATALOGS.filter((c) => selectedCatIds.includes(c.id));
    const totalQuestions = chosen.reduce((acc, c) => acc + c.questionPoolCount, 0);
    return { count: chosen.length, totalQuestions };
  }, [selectedCatIds]);

  const toggleCat = (id: string) => {
    playTone('click');
    setSelectedCatIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleAllVisible = () => {
    playTone('click');
    const visibleIds = filteredCatalogs.map((c) => c.id);
    const allSelected = visibleIds.every((id) => selectedCatIds.includes(id));
    if (allSelected) {
      setSelectedCatIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedCatIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const persistLetters = (
    nextOwners: (0 | 1 | 2)[],
    nextTurn: 1 | 2,
    nextWinner: 0 | 1 | 2,
    lettersArr = boardLetters,
    id = roundId
  ) => {
    if (!id) return;
    saveRound({
      id,
      type: 'letters',
      title: `${displayTeam1} ضد ${displayTeam2}`,
      team1Name: displayTeam1,
      team2Name: displayTeam2,
      team1Color,
      team2Color,
      primaryTimer,
      stealTimer,
      selectedCategoryIds: selectedCatIds,
      boardLetters: lettersArr,
      owners: nextOwners,
      currentTurn: nextTurn,
      winner: nextWinner,
      updatedAt: new Date().toLocaleString('ar-SA'),
    });
  };

  const startBoardRound = () => {
    if (selectedCatIds.length === 0) {
      showToast('اختر كتالوجاً واحداً على الأقل لبدء الجولة.', 'warning');
      return;
    }
    const ok = spendCredits(1, 'سباق المسار (خلية الحروف)');
    if (!ok) return;

    const shuffledLetters = [...ARABIC_BOARD_LETTERS]
      .sort(() => Math.random() - 0.5)
      .slice(0, 25);
    const newId = `lt-${Date.now()}`;
    const emptyOwners: (0 | 1 | 2)[] = Array(25).fill(0);

    setRoundId(newId);
    setBoardLetters(shuffledLetters);
    setOwners(emptyOwners);
    setGoldenCells(pickTwoGoldenCells());
    setTeamPowers({ t1ExtraTime: true, t2ExtraTime: true });
    setBuzzedTeam(0);
    setWinner(0);
    setWinningPath([]);
    setManualEditMode(false);
    setEditingCellIdx(null);
    setStep(3);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    setDrawingFirst(true);
    playTone('buzzer');
    let flips = 0;
    const iv = setInterval(() => {
      setCurrentTurn((prev) => (prev === 1 ? 2 : 1));
      flips++;
      if (flips >= 8) {
        clearInterval(iv);
        const first: 1 | 2 = Math.random() < 0.5 ? 1 : 2;
        setCurrentTurn(first);
        setDrawingFirst(false);
        playTone('correct');
        showToast(
          `القرعة منحت البداية لفريق «${first === 1 ? displayTeam1 : displayTeam2}»!`,
          'success'
        );
        persistLetters(emptyOwners, first, 0, shuffledLetters, newId);
      }
    }, 100);
  };

  const pickQuestionForLetter = (letter: string): LetterQuestion => {
    const seenSet = new Set(seenLetterIds);
    const matchingSelected = fullLetterBank.filter(
      (q) => q.letter === letter && selectedCatIds.includes(q.catalogId) && !seenSet.has(q.id)
    );
    if (matchingSelected.length > 0) {
      return matchingSelected[Math.floor(Math.random() * matchingSelected.length)];
    }
    const matchingLetter = fullLetterBank.filter(
      (q) => q.letter === letter && !seenSet.has(q.id)
    );
    if (matchingLetter.length > 0) {
      return matchingLetter[Math.floor(Math.random() * matchingLetter.length)];
    }
    const anyLetter = fullLetterBank.filter((q) => q.letter === letter);
    return anyLetter[Math.floor(Math.random() * anyLetter.length)] ?? fullLetterBank[0];
  };

  const detectTeamWin = (nextOwners: (0 | 1 | 2)[], team: 1 | 2): number[] | null => {
    if (freeDirectionMode) {
      return (
        findPathForAxis(nextOwners, team, 'vertical') ||
        findPathForAxis(nextOwners, team, 'horizontal')
      );
    }
    const axis = team === 1 ? team1Axis : team2Axis;
    return findPathForAxis(nextOwners, team, axis);
  };

  const openHexCell = (idx: number) => {
    if (drawingFirst) return;
    if (manualEditMode) {
      playTone('click');
      setEditingCellIdx(idx);
      return;
    }
    if (winner !== 0 || owners[idx] !== 0) return;
    playTone('click');
    const letter = boardLetters[idx];
    const q = pickQuestionForLetter(letter);
    markLetterSeen([q.id]);
    setActiveCellIdx(idx);
    setActiveQuestion(q);
    setTimerStage('primary');
    setSecondsLeft(primaryTimer);
    setShowAnswer(false);
    setBuzzedTeam(0);
    setStep(4);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const reshuffleBoardLetters = () => {
    if (owners.some((o) => o !== 0)) return;
    playTone('click');
    const nextLetters = [...ARABIC_BOARD_LETTERS].sort(() => Math.random() - 0.5).slice(0, 25);
    setBoardLetters(nextLetters);
    setGoldenCells(pickTwoGoldenCells());
    persistLetters(owners, currentTurn, winner, nextLetters);
    showToast('تم خلط الحروف الـ ٢٥ وتوزيع خليتَين ذهبيتَين جديدتين!', 'info');
  };

  const manualReassignCell = (cellIdx: number, newOwner: 0 | 1 | 2) => {
    const nextOwners = [...owners];
    nextOwners[cellIdx] = newOwner;

    const p1 = detectTeamWin(nextOwners, 1);
    const p2 = detectTeamWin(nextOwners, 2);
    let nextWinner: 0 | 1 | 2 = 0;
    let nextPath: number[] = [];
    if (p1) {
      nextWinner = 1;
      nextPath = p1;
    } else if (p2) {
      nextWinner = 2;
      nextPath = p2;
    }

    setOwners(nextOwners);
    setWinner(nextWinner);
    setWinningPath(nextPath);
    setEditingCellIdx(null);
    playTone('correct');
    persistLetters(nextOwners, currentTurn, nextWinner);
    showToast(
      `تم تعديل خلية حرف «${boardLetters[cellIdx]}» إلى ${
        newOwner === 1 ? displayTeam1 : newOwner === 2 ? displayTeam2 : 'مفتوحة (بدون مالك)'
      }.`,
      'info'
    );
  };

  const swapCellQuestion = () => {
    if (activeCellIdx === null) return;
    playTone('buzzer');
    const letter = boardLetters[activeCellIdx];
    const nextQ = pickQuestionForLetter(letter);
    markLetterSeen([nextQ.id]);
    setActiveQuestion(nextQ);
    setTimerStage('primary');
    setSecondsLeft(primaryTimer);
    setShowAnswer(false);
    setBuzzedTeam(0);
  };

  const awardHexCell = (team: 0 | 1 | 2) => {
    if (activeCellIdx === null) return;
    const wasGolden = goldenCells.includes(activeCellIdx);
    const nextOwners = [...owners];
    nextOwners[activeCellIdx] = team;

    let nextWinner: 0 | 1 | 2 = 0;
    let nextPath: number[] = [];

    if (team !== 0) {
      playTone('correct');
      const winPath = detectTeamWin(nextOwners, team);
      if (winPath) {
        nextWinner = team;
        nextPath = winPath;
        playTone('win');
      } else if (wasGolden) {
        showToast(
          `⭐ خلية ذهبية! فاز بها فريق «${team === 1 ? displayTeam1 : displayTeam2}» واحتفظ بأولوية اختيار الحرف القادم!`,
          'success'
        );
      }
    } else {
      playTone('wrong');
    }

    const nextTurn: 1 | 2 = team === 0 ? (currentTurn === 1 ? 2 : 1) : team;
    setOwners(nextOwners);
    setCurrentTurn(nextTurn);
    setWinner(nextWinner);
    setWinningPath(nextPath);
    setActiveCellIdx(null);
    setActiveQuestion(null);
    setBuzzedTeam(0);
    setStep(3);
    persistLetters(nextOwners, nextTurn, nextWinner);
  };

  // Edge bar colors dynamically follow chosen axis!
  const topBottomColor = team1Axis === 'vertical' ? team1Color : team2Color;
  const leftRightColor = team1Axis === 'vertical' ? team2Color : team1Color;

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar variant="game" />

      {(step === 1 || step === 2) && (
        <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 pt-7">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-xs sm:text-sm font-black">
              <button
                type="button"
                onClick={() => setStep(1)}
                className={`inline-flex items-center gap-2 transition ${
                  step === 1 ? 'text-[#151B26]' : 'text-slate-500 hover:text-[#151B26]'
                }`}
              >
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-lg border-[1.5px] border-[#151B26] text-xs font-black ${
                    step === 1 ? 'bg-[#C4EFE0] text-[#151B26]' : 'bg-white text-[#151B26]'
                  }`}
                >
                  {step > 1 ? '✓' : '١'}
                </span>
                <span>إعداد الفريقين والمسارات</span>
              </button>

              <span className="h-0.5 w-8 bg-[#151B26]/25" />

              <button
                type="button"
                onClick={() => setStep(2)}
                className={`inline-flex items-center gap-2 transition ${
                  step === 2 ? 'text-[#151B26]' : 'text-slate-500 hover:text-[#151B26]'
                }`}
              >
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-lg border-[1.5px] border-[#151B26] text-xs font-black ${
                    step === 2 ? 'bg-[#C4EFE0] text-[#151B26]' : 'bg-white text-slate-600'
                  }`}
                >
                  ٢
                </span>
                <span>كتالوجات الأسئلة ({LETTER_CATALOGS.length})</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setRulesModalOpen(true)}
              className="btn-ghost-arena inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-black"
            >
              <HelpCircle className="h-4 w-4 text-[#0D7C66]" />
              <span>قواعد سباق المسار</span>
            </button>
          </div>
        </div>
      )}

      {/* ================= STEP 1 ================= */}
      {step === 1 && (
        <main className="mx-auto w-full max-w-4xl flex-1 px-4 sm:px-6 pt-7 pb-16">
          <div className="mb-7">
            <h1 className="font-display text-3xl sm:text-4xl font-black text-[#151B26]">
              إعداد <span className="text-[#D6452D]">سباق المسار</span> (خلية الحروف)
            </h1>
            <p className="mt-1.5 text-sm font-medium text-slate-600">
              سمّوا الفريقين براحتكم (أو اتركوها فارغة)، اختاروا اتجاه المسار والألوان ووقت الإجابة.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-11 items-center gap-4">
            <div className="md:col-span-5 rounded-2xl poster-card p-5">
              <div className="flex items-center justify-between mb-3">
                <label className="text-sm font-black text-[#151B26]">اسم الفريق الأول (اختياري)</label>
                <span
                  className="hex-cell flex h-9 w-8 items-center justify-center text-white"
                  style={{ backgroundColor: team1Color }}
                >
                  {team1Axis === 'vertical' ? (
                    <MoveVertical className="h-4 w-4" />
                  ) : (
                    <MoveHorizontal className="h-4 w-4" />
                  )}
                </span>
              </div>
              <input
                type="text"
                value={team1Name}
                onChange={(e) => setTeam1Name(e.target.value)}
                placeholder="مثال: الصقور"
                className="w-full rounded-xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] px-4 py-3 text-base font-black text-[#151B26] placeholder:text-slate-400 focus:bg-white focus:outline-none"
              />
              <p className="mt-3 flex items-center gap-1.5 text-xs font-extrabold text-slate-700">
                {freeDirectionMode ? (
                  <span className="text-[#0D7C66]">مسار حر: يربط أي طرفين متقابلين</span>
                ) : team1Axis === 'vertical' ? (
                  <>
                    <MoveVertical className="h-3.5 w-3.5" style={{ color: team1Color }} />
                    <span>المسار: من أعلى الشبكة إلى أسفلها</span>
                  </>
                ) : (
                  <>
                    <MoveHorizontal className="h-3.5 w-3.5" style={{ color: team1Color }} />
                    <span>المسار: من يمين الشبكة إلى يسارها</span>
                  </>
                )}
              </p>
            </div>

            <div className="md:col-span-1 flex flex-col items-center justify-center gap-2">
              <span className="font-display font-black text-xl text-[#D6452D]">VS</span>
              {!freeDirectionMode && (
                <button
                  type="button"
                  onClick={() => {
                    playTone('click');
                    setTeam1Axis((a) => (a === 'vertical' ? 'horizontal' : 'vertical'));
                  }}
                  title="تبديل اتجاه المسار بين الفريقين"
                  className="btn-mint flex h-10 w-10 items-center justify-center rounded-xl"
                >
                  <ArrowLeftRight className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="md:col-span-5 rounded-2xl poster-card p-5">
              <div className="flex items-center justify-between mb-3">
                <label className="text-sm font-black text-[#151B26]">اسم الفريق الثاني (اختياري)</label>
                <span
                  className="hex-cell flex h-9 w-8 items-center justify-center text-white"
                  style={{ backgroundColor: team2Color }}
                >
                  {team2Axis === 'vertical' ? (
                    <MoveVertical className="h-4 w-4" />
                  ) : (
                    <MoveHorizontal className="h-4 w-4" />
                  )}
                </span>
              </div>
              <input
                type="text"
                value={team2Name}
                onChange={(e) => setTeam2Name(e.target.value)}
                placeholder="مثال: النشامى"
                className="w-full rounded-xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] px-4 py-3 text-base font-black text-[#151B26] placeholder:text-slate-400 focus:bg-white focus:outline-none"
              />
              <p className="mt-3 flex items-center gap-1.5 text-xs font-extrabold text-slate-700">
                {freeDirectionMode ? (
                  <span className="text-[#D6452D]">مسار حر: يربط أي طرفين متقابلين</span>
                ) : team2Axis === 'vertical' ? (
                  <>
                    <MoveVertical className="h-3.5 w-3.5" style={{ color: team2Color }} />
                    <span>المسار: من أعلى الشبكة إلى أسفلها</span>
                  </>
                ) : (
                  <>
                    <MoveHorizontal className="h-3.5 w-3.5" style={{ color: team2Color }} />
                    <span>المسار: من يمين الشبكة إلى يسارها</span>
                  </>
                )}
              </p>
            </div>
          </div>

          {/* Direction Mode Toggle */}
          <div className="mt-4 rounded-2xl poster-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-black text-[#151B26]">نمط الفوز بالمسار</div>
              <div className="text-[11px] font-medium text-slate-600">
                اختر بين الكلاسيكي (أعلى-أسفل ضد يمين-يسار مع إمكانية التبديل) أو النمط الحر (أي مسار يصل طرفين متقابلين)
              </div>
            </div>
            <div className="flex items-center gap-1.5 rounded-xl bg-[#F7F4ED] p-1 border-[1.5px] border-[#151B26] shrink-0">
              <button
                type="button"
                onClick={() => {
                  playTone('click');
                  setFreeDirectionMode(false);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-black transition ${
                  !freeDirectionMode ? 'bg-[#0D7C66] text-white border border-[#151B26]' : 'text-slate-600 hover:text-[#151B26]'
                }`}
              >
                كلاسيكي (محدد)
              </button>
              <button
                type="button"
                onClick={() => {
                  playTone('click');
                  setFreeDirectionMode(true);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-black transition ${
                  freeDirectionMode ? 'bg-[#D6452D] text-white border border-[#151B26]' : 'text-slate-600 hover:text-[#151B26]'
                }`}
              >
                مسار حر (مرن)
              </button>
            </div>
          </div>

          {/* Colors & Timers Accordion */}
          <section className="mt-5 rounded-2xl poster-card overflow-hidden">
            <button
              type="button"
              onClick={() => setSettingsOpen((v) => !v)}
              className="flex w-full items-center justify-between px-5 py-4 text-right hover:bg-[#F7F4ED]"
            >
              <span className="text-sm sm:text-base font-black text-[#151B26]">
                تخصيص الألوان والمؤقتات
              </span>
              <div className="flex items-center gap-3 text-xs font-bold text-slate-600">
                <span>
                  {primaryTimer} / {stealTimer} ثانية
                </span>
                {settingsOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </div>
            </button>

            {settingsOpen && (
              <div className="border-t border-[#151B26]/15 p-5 space-y-6">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                    <span className="text-xs font-black text-[#151B26]">أطقم الألوان المريحة</span>
                    <button
                      type="button"
                      onClick={() => setShowCustomColors((v) => !v)}
                      className="btn-ghost-arena inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-black"
                    >
                      <Palette className="h-3.5 w-3.5 text-[#0D7C66]" />
                      تخصيص يدوي
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {TEAM_COLOR_PRESETS.map((preset) => {
                      const active = team1Color === preset.team1 && team2Color === preset.team2;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            playTone('click');
                            setTeam1Color(preset.team1);
                            setTeam2Color(preset.team2);
                          }}
                          title={preset.name}
                          className={`relative flex items-center gap-1 rounded-xl border-[1.5px] border-[#151B26] px-3 py-2 transition ${
                            active
                              ? 'bg-[#C4EFE0] shadow-[3px_3px_0px_#151B26]'
                              : 'bg-[#F7F4ED] hover:bg-white'
                          }`}
                        >
                          {active && (
                            <span className="absolute -top-2 -right-2 flex h-5 w-5 items-center justify-center rounded-full border border-[#151B26] bg-[#0D7C66] text-white">
                              <Check className="h-3 w-3 stroke-[3]" />
                            </span>
                          )}
                          <span className="hex-cell h-6 w-5" style={{ backgroundColor: preset.team1 }} />
                          <span className="hex-cell h-6 w-5" style={{ backgroundColor: preset.team2 }} />
                        </button>
                      );
                    })}
                  </div>

                  {showCustomColors && (
                    <div className="mt-4 flex flex-wrap items-center gap-6 rounded-xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] p-3.5 text-xs">
                      <label className="flex items-center gap-2.5 text-[#151B26] font-black">
                        <span>لون الفريق ١:</span>
                        <input type="color" value={team1Color} onChange={(e) => setTeam1Color(e.target.value)} className="h-8 w-10 cursor-pointer rounded bg-transparent" />
                      </label>
                      <label className="flex items-center gap-2.5 text-[#151B26] font-black">
                        <span>لون الفريق ٢:</span>
                        <input type="color" value={team2Color} onChange={(e) => setTeam2Color(e.target.value)} className="h-8 w-10 cursor-pointer rounded bg-transparent" />
                      </label>
                    </div>
                  )}
                </div>

                <div className="rounded-xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-black text-[#151B26] mb-1.5">
                      مؤقت الفريق المختار (ثانية)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={300}
                      value={primaryTimer}
                      onChange={(e) => setPrimaryTimer(Math.max(5, Math.min(300, Number(e.target.value) || 60)))}
                      className="w-full rounded-xl border-[1.5px] border-[#151B26] bg-white py-2.5 text-center text-base font-black text-[#151B26] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-black text-[#151B26] mb-1.5">
                      مؤقت خطف الحرف (ثانية)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={stealTimer}
                      onChange={(e) => setStealTimer(Math.max(1, Math.min(60, Number(e.target.value) || 10)))}
                      className="w-full rounded-xl border-[1.5px] border-[#151B26] bg-white py-2.5 text-center text-base font-black text-[#151B26] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            )}
          </section>

          <div className="mt-8 flex justify-center">
            <button
              type="button"
              onClick={() => {
                playTone('click');
                setStep(2);
              }}
              className="btn-mint inline-flex items-center gap-2 rounded-xl px-10 py-3.5 text-sm sm:text-base font-black"
            >
              <span>التالي · اختيار الكتالوجات ({LETTER_CATALOGS.length})</span>
              <ArrowLeft className="h-4 w-4" />
            </button>
          </div>
        </main>
      )}

      {/* ================= STEP 2: 49 REAL-PHOTO CATALOGS ================= */}
      {step === 2 && (
        <>
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 pt-6 pb-32">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
              <div>
                <h1 className="font-display text-3xl sm:text-4xl font-black text-[#151B26]">
                  اختر كتالوجات الأسئلة
                </h1>
                <p className="mt-1 text-sm font-medium text-slate-600">
                  {LETTER_CATALOGS.length} كتالوجاً بصور واقعية وتغطية كاملة لـ ٢٨ حرفاً عربياً.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="btn-ghost-arena inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black"
              >
                <ArrowRight className="h-3.5 w-3.5" />
                العودة لإعداد الفريقين
              </button>
            </div>

            <div className="rounded-2xl poster-card p-4 sm:p-5">
              <div className="relative">
                <Search className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث باسم الكتالوج..."
                  className="w-full rounded-xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] pr-10 pl-4 py-3 text-sm font-bold text-[#151B26] placeholder:text-slate-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="mt-4 flex items-center gap-2 overflow-x-auto pb-2">
                <button
                  type="button"
                  onClick={() => setActiveFilter('all')}
                  className={`shrink-0 rounded-xl border-[1.5px] border-[#151B26] px-3.5 py-2 text-xs font-black transition ${
                    activeFilter === 'all' ? 'bg-[#151B26] text-white' : 'bg-[#F7F4ED] text-[#151B26]'
                  }`}
                >
                  الكل ({LETTER_CATALOGS.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveFilter('selected')}
                  className={`shrink-0 rounded-xl border-[1.5px] border-[#151B26] px-3.5 py-2 text-xs font-black transition ${
                    activeFilter === 'selected' ? 'bg-[#0D7C66] text-white' : 'bg-[#F7F4ED] text-[#151B26]'
                  }`}
                >
                  المختارة ({selectedCatIds.length})
                </button>
                {LETTER_FILTER_GROUPS.map((grp) => {
                  const count = LETTER_CATALOGS.filter((c) => c.collection === grp).length;
                  return (
                    <button
                      key={grp}
                      type="button"
                      onClick={() => setActiveFilter(grp)}
                      className={`shrink-0 rounded-xl border-[1.5px] border-[#151B26] px-3.5 py-2 text-xs font-extrabold transition ${
                        activeFilter === grp ? 'bg-[#D6452D] text-white' : 'bg-[#F7F4ED] text-[#151B26]'
                      }`}
                    >
                      {grp} ({count})
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-600">
                  {filteredCatalogs.length} كتالوج ظاهر · <strong className="text-[#1A1526]">المحدد: {selectedCatIds.length}</strong>
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {selectedCatIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        playTone('click');
                        setSelectedCatIds([]);
                        showToast('تم إلغاء تحديد جميع الكتالوجات.', 'info');
                      }}
                      className="btn-coral interactive-pill inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-black"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>إلغاء تحديد الكل ({selectedCatIds.length})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={toggleAllVisible}
                    className="btn-ghost-arena interactive-pill rounded-lg px-3 py-1.5 text-xs font-black"
                  >
                    {filteredCatalogs.every((c) => selectedCatIds.includes(c.id))
                      ? 'إلغاء تحديد المعروض'
                      : 'تحديد كل المعروض'}
                  </button>
                </div>
              </div>

              {/* Interactive Real-Photo Catalog Cards */}
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
                {filteredCatalogs.map((cat) => {
                  const selected = selectedCatIds.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => toggleCat(cat.id)}
                      className={`group interactive-card relative flex flex-col overflow-hidden rounded-2xl border-2 border-[#1E1730] bg-[#EDE8F5] dark:bg-[#1B162A] text-right ${
                        selected
                          ? 'selected-catalog-card'
                          : 'opacity-80 hover:opacity-100 shadow-[3px_3px_0px_#1E1730]'
                      }`}
                    >
                      <span
                        className={`absolute top-2 left-2 z-20 flex h-6 w-6 items-center justify-center rounded-lg border-[1.5px] border-[#1E1730] transition ${
                          selected
                            ? 'bg-[#10D9A3] text-[#0B1E1A] animate-pill-pop'
                            : 'badge-surface text-transparent'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                      </span>

                      <div className="card-sheen w-full border-b-[1.5px] border-[#1E1730]">
                        <CatalogCoverArt
                          catalogId={cat.id}
                          accentFrom={cat.accentFrom}
                          accentTo={cat.accentTo}
                          title={cat.title}
                          className="h-28"
                        />
                      </div>

                      <div className="p-3">
                        <div className="text-xs font-black text-[#1A1526] line-clamp-1">{cat.title}</div>
                        <div className="mt-0.5 text-[10px] font-bold text-slate-500">{cat.collection}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </main>

          <div className="fixed bottom-0 inset-x-0 z-30 border-t-2 border-[#1E1730] bg-[#EDE8F5] dark:bg-[#1B162A]">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6 py-3.5">
              <div>
                <div className="text-sm font-black text-[#1A1526]">
                  {selectedStats.count} كتالوج · {selectedStats.totalQuestions} سؤالاً متنوعاً
                </div>
                <div className="text-xs font-medium text-slate-600">
                  تغطية كاملة لـ ٢٨ حرفاً عربياً مع نظام منع التكرار وتعديل الخلايا اليدوي
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {selectedCatIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      playTone('click');
                      setSelectedCatIds([]);
                      showToast('تم إلغاء تحديد جميع الكتالوجات.', 'info');
                    }}
                    className="btn-ghost-arena interactive-pill inline-flex items-center gap-1.5 rounded-xl px-4 py-3 text-xs font-black"
                  >
                    <X className="h-3.5 w-3.5 text-[#D6452D]" />
                    <span>إلغاء تحديد الكل</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={startBoardRound}
                  disabled={selectedCatIds.length === 0}
                  className="btn-mint interactive-pill inline-flex items-center gap-2 rounded-xl px-7 py-3 text-sm font-black"
                >
                  <span>انطلاق سباق المسار</span>
                  <ArrowLeft className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ================= STEP 3: AUTHENTIC INTERLOCKING 7x7 HEXAGONAL HONEYCOMB BOARD ================= */}
      {step === 3 && (
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 py-6">
          <div className="grid grid-cols-1 md:grid-cols-3 items-stretch gap-3.5 mb-5">
            <div
              onClick={() => setCurrentTurn(1)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && setCurrentTurn(1)}
              className={`cursor-pointer rounded-2xl border-[1.5px] border-[#151B26] bg-white p-4 transition flex flex-col justify-between ${
                currentTurn === 1 ? 'shadow-[5px_5px_0px_#0D7C66] -translate-y-0.5 ring-3 ring-[#0D7C66]' : 'shadow-[3px_3px_0px_#151B26] opacity-90'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span
                    className="hex-cell flex h-9 w-8 items-center justify-center text-white"
                    style={{ backgroundColor: team1Color }}
                  >
                    {team1Axis === 'vertical' ? <MoveVertical className="h-4 w-4" /> : <MoveHorizontal className="h-4 w-4" />}
                  </span>
                  <div>
                    <div className="text-sm font-black text-[#151B26]">{displayTeam1}</div>
                    <div className="text-[11px] font-bold text-slate-600">
                      {freeDirectionMode ? 'مسار حر' : team1Axis === 'vertical' ? 'أعلى ↕ أسفل' : 'يمين ↔ يسار'}
                    </div>
                  </div>
                </div>
                <div className="font-display text-3xl font-black text-[#151B26]">
                  {owners.filter((o) => o === 1).length}
                </div>
              </div>
              <div className="mt-2.5 pt-2 border-t border-[#151B26]/10 flex items-center justify-between text-[11px] font-extrabold">
                <span className="text-slate-500">الأقرب للوصل:</span>
                <span
                  className={`rounded-md px-2 py-0.5 ${
                    team1StepsToWin === 0
                      ? 'bg-[#0D7C66] text-white'
                      : team1StepsToWin === 1
                      ? 'bg-[#D6452D] text-white animate-pulse'
                      : team1StepsToWin === 2
                      ? 'bg-[#FEF3DC] text-[#92400E]'
                      : 'bg-[#F7F4ED] text-slate-600'
                  }`}
                >
                  {team1StepsToWin === 0
                    ? '🏆 مكتمل!'
                    : team1StepsToWin === 1
                    ? '⚡ خطوة واحدة للفوز!'
                    : team1StepsToWin === 2
                    ? '🔥 خطوتان للفوز'
                    : Number.isFinite(team1StepsToWin)
                    ? `باقي ${team1StepsToWin} خطوات`
                    : 'مسار مغلق'}
                </span>
              </div>
            </div>

            <div className="rounded-2xl border-[1.5px] border-[#151B26] bg-[#151B26] p-4 text-center text-white shadow-[4px_4px_0px_#0D7C66] flex flex-col justify-center">
              {drawingFirst ? (
                <div className="flex items-center justify-center gap-2 text-sm font-black text-[#C4EFE0]">
                  <Dices className="h-5 w-5 animate-spin" />
                  <span>جاري سحب القرعة...</span>
                </div>
              ) : winner !== 0 ? (
                <div className="space-y-1">
                  <div className="text-base font-black text-[#C4EFE0]">
                    🏆 فاز فريق {winner === 1 ? displayTeam1 : displayTeam2}!
                  </div>
                  <button type="button" onClick={startBoardRound} className="text-xs font-black text-[#FDECE8] hover:underline">
                    جولة جديدة بحروف عشوائية
                  </button>
                </div>
              ) : (
                <div>
                  <div className="text-[11px] font-bold text-slate-400">دور اختيار الحرف الآن</div>
                  <div className="mt-1 text-base font-black text-[#C4EFE0]">
                    {currentTurn === 1 ? displayTeam1 : displayTeam2}
                  </div>
                  <div className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
                    <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                    <span>خليتان ذهبيتان على اللوحة</span>
                  </div>
                </div>
              )}
            </div>

            <div
              onClick={() => setCurrentTurn(2)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && setCurrentTurn(2)}
              className={`cursor-pointer rounded-2xl border-[1.5px] border-[#151B26] bg-white p-4 transition flex flex-col justify-between ${
                currentTurn === 2 ? 'shadow-[5px_5px_0px_#D6452D] -translate-y-0.5 ring-3 ring-[#D6452D]' : 'shadow-[3px_3px_0px_#151B26] opacity-90'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span
                    className="hex-cell flex h-9 w-8 items-center justify-center text-white"
                    style={{ backgroundColor: team2Color }}
                  >
                    {team2Axis === 'vertical' ? <MoveVertical className="h-4 w-4" /> : <MoveHorizontal className="h-4 w-4" />}
                  </span>
                  <div>
                    <div className="text-sm font-black text-[#151B26]">{displayTeam2}</div>
                    <div className="text-[11px] font-bold text-slate-600">
                      {freeDirectionMode ? 'مسار حر' : team2Axis === 'vertical' ? 'أعلى ↕ أسفل' : 'يمين ↔ يسار'}
                    </div>
                  </div>
                </div>
                <div className="font-display text-3xl font-black text-[#151B26]">
                  {owners.filter((o) => o === 2).length}
                </div>
              </div>
              <div className="mt-2.5 pt-2 border-t border-[#151B26]/10 flex items-center justify-between text-[11px] font-extrabold">
                <span className="text-slate-500">الأقرب للوصل:</span>
                <span
                  className={`rounded-md px-2 py-0.5 ${
                    team2StepsToWin === 0
                      ? 'bg-[#0D7C66] text-white'
                      : team2StepsToWin === 1
                      ? 'bg-[#D6452D] text-white animate-pulse'
                      : team2StepsToWin === 2
                      ? 'bg-[#FEF3DC] text-[#92400E]'
                      : 'bg-[#F7F4ED] text-slate-600'
                  }`}
                >
                  {team2StepsToWin === 0
                    ? '🏆 مكتمل!'
                    : team2StepsToWin === 1
                    ? '⚡ خطوة واحدة للفوز!'
                    : team2StepsToWin === 2
                    ? '🔥 خطوتان للفوز'
                    : Number.isFinite(team2StepsToWin)
                    ? `باقي ${team2StepsToWin} خطوات`
                    : 'مسار مغلق'}
                </span>
              </div>
            </div>
          </div>

          {/* Manual Cell Edit Mode Notice */}
          {manualEditMode && (
            <div className="mb-4 rounded-2xl border-[1.5px] border-[#151B26] bg-[#FEF3DC] px-4 py-3 text-xs font-black text-[#92400E] flex flex-wrap items-center justify-between gap-2 animate-pop-in">
              <span>✏️ وضع التصحيح اليدوي مفعّل: اضغط على أي خلية في الشبكة لتغيير لونها أو إعادة فتحها.</span>
              <button
                type="button"
                onClick={() => {
                  setManualEditMode(false);
                  setEditingCellIdx(null);
                }}
                className="rounded-lg border border-[#151B26] bg-white px-3 py-1 text-[11px] font-black text-[#151B26]"
              >
                إنهاء التعديل
              </button>
            </div>
          )}

          {winner !== 0 && (
            <div className="mb-6 rounded-2xl border-2 border-[#151B26] bg-[#C4EFE0] p-5 shadow-[5px_5px_0px_#151B26] flex flex-col sm:flex-row items-center justify-between gap-4 animate-pop-in">
              <div className="flex items-center gap-3">
                <Trophy className="h-9 w-9 text-[#0D7C66] shrink-0" />
                <div>
                  <h2 className="text-xl font-black text-[#151B26]">
                    مبروك لفريق «{winner === 1 ? displayTeam1 : displayTeam2}» إكمال المسار!
                  </h2>
                  <p className="text-xs font-bold text-slate-700">المسار الفائز مضيء الآن عبر الخلايا المتصلة.</p>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <button type="button" onClick={startBoardRound} className="btn-ink rounded-xl px-5 py-2.5 text-xs font-black">
                  جولة جديدة
                </button>
                <Link to="/arena" className="btn-ghost-arena rounded-xl px-4 py-2.5 text-xs font-black">
                  ساحة الألعاب
                </Link>
              </div>
            </div>
          )}

          {/* AUTHENTIC 7x7 INTERLOCKING HONEYCOMB HEXAGONAL ARENA (Real Colored Border Cells!) */}
          <div className="relative mx-auto max-w-[660px] rounded-3xl border-2 border-[#151B26] bg-white p-3 sm:p-6 shadow-[7px_7px_0px_#151B26]">
            {/* Legend Pill Bar */}
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-2 text-[11px] font-black">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5 text-[#151B26]">
                  <span className="hex-cell inline-block h-4 w-3.5" style={{ backgroundColor: topBottomColor }} />
                  {freeDirectionMode ? 'خلايا الإطار الذهبي (مسار حر)' : 'خلايا الأعلى والأسفل'}
                </span>
                {!freeDirectionMode && (
                  <span className="inline-flex items-center gap-1.5 text-[#151B26]">
                    <span className="hex-cell inline-block h-4 w-3.5" style={{ backgroundColor: leftRightColor }} />
                    خلايا اليمين واليسار
                  </span>
                )}
              </div>
              <span className="inline-flex items-center gap-1 text-[#B45309]">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                خلية ذهبية = أولوية الدور
              </span>
            </div>

            <svg
              viewBox={`0 0 ${BOARD_VB_W} ${BOARD_VB_H}`}
              className="w-full h-auto select-none drop-shadow-sm"
              role="region"
              aria-label="لوحة خلية الحروف السداسية"
            >
              <defs>
                <filter id="winGlow" x="-30%" y="-30%" width="160%" height="160%">
                  <feGaussianBlur stdDeviation="4" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* 1. PERIMETER HEXAGONAL BORDER CELLS (Top, Bottom, Left, Right + 4 Split Corners!) */}
              {/* Top Border Row (gridRow = 0, cols 0..5) */}
              {[0, 1, 2, 3, 4, 5].map((gc) => {
                const { cx, cy } = gridHexCenter(0, gc);
                const verts = hexVerts(cx, cy, HEX_R - 1.5);
                const innerVerts = hexVerts(cx, cy, HEX_R - 7);
                const isLeftCorner = gc === 0;
                const isRightCorner = gc === 5;
                const fillTB = freeDirectionMode ? '#D97706' : topBottomColor;
                const fillLR = freeDirectionMode ? '#1E293B' : leftRightColor;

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
                      stroke="rgba(255,255,255,0.22)"
                      strokeWidth="1.5"
                    />
                    <path
                      d={`M ${cx - 8} ${cy - 3} L ${cx} ${cy + 6} L ${cx + 8} ${cy - 3}`}
                      fill="none"
                      stroke="rgba(255,255,255,0.65)"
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
                const fillTB = freeDirectionMode ? '#D97706' : topBottomColor;
                const fillLR = freeDirectionMode ? '#1E293B' : leftRightColor;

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
                      stroke="rgba(255,255,255,0.22)"
                      strokeWidth="1.5"
                    />
                    <path
                      d={`M ${cx - 8} ${cy + 3} L ${cx} ${cy - 6} L ${cx + 8} ${cy + 3}`}
                      fill="none"
                      stroke="rgba(255,255,255,0.65)"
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
                  const fillLR = freeDirectionMode ? '#1E293B' : leftRightColor;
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
                        stroke="rgba(255,255,255,0.22)"
                        strokeWidth="1.5"
                      />
                      <path
                        d={
                          isLeft
                            ? `M ${cx - 3} ${cy - 8} L ${cx + 6} ${cy} L ${cx - 3} ${cy + 8}`
                            : `M ${cx + 3} ${cy - 8} L ${cx - 6} ${cy} L ${cx + 3} ${cy + 8}`
                        }
                        fill="none"
                        stroke="rgba(255,255,255,0.65)"
                        strokeWidth="2.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </g>
                  );
                })
              )}

              {/* 2. PLAYABLE 5x5 ARABIC LETTER HEXAGONS (Interlocking directly into borders!) */}
              {[0, 1, 2, 3, 4].map((r) =>
                [0, 1, 2, 3, 4].map((c) => {
                  const idx = r * 5 + c;
                  const { cx, cy } = gridHexCenter(r + 1, c + 1);
                  const verts = hexVerts(cx, cy, HEX_R - 1.5);
                  const innerVerts = hexVerts(cx, cy, HEX_R - 6.5);
                  const owner = owners[idx];
                  const isWinCell = winningPath.includes(idx);
                  const isGolden = goldenCells.includes(idx) && owner === 0;
                  const canClick = manualEditMode || (owner === 0 && winner === 0 && !drawingFirst);
                  const fill =
                    owner === 1
                      ? team1Color
                      : owner === 2
                      ? team2Color
                      : isGolden
                      ? '#FFFBEB'
                      : '#F7F4ED';
                  const strokeCol = isWinCell
                    ? '#FBBF24'
                    : manualEditMode
                    ? '#D97706'
                    : isGolden
                    ? '#D97706'
                    : '#151B26';
                  const textColor = owner === 0 ? '#151B26' : '#FFFFFF';

                  return (
                    <g
                      key={`cell-${idx}`}
                      onClick={() => canClick && openHexCell(idx)}
                      className={`transition-transform duration-150 ${
                        canClick ? 'cursor-pointer hover:opacity-90' : 'cursor-default'
                      }`}
                      role="button"
                      tabIndex={canClick ? 0 : -1}
                      aria-label={`خلية حرف ${boardLetters[idx]}`}
                      onKeyDown={(e) => {
                        if ((e.key === 'Enter' || e.key === ' ') && canClick) {
                          e.preventDefault();
                          openHexCell(idx);
                        }
                      }}
                    >
                      <polygon
                        points={pts(verts)}
                        fill={fill}
                        stroke={strokeCol}
                        strokeWidth={isWinCell ? '5' : manualEditMode ? '4' : '3.2'}
                        strokeLinejoin="round"
                        filter={isWinCell ? 'url(#winGlow)' : undefined}
                      />
                      <polygon
                        points={pts(innerVerts)}
                        fill="none"
                        stroke={
                          owner === 0
                            ? isGolden
                              ? 'rgba(217,119,6,0.35)'
                              : 'rgba(21,27,38,0.08)'
                            : 'rgba(255,255,255,0.28)'
                        }
                        strokeWidth="1.5"
                      />
                      {isGolden && (
                        <text
                          x={cx}
                          y={cy - 22}
                          textAnchor="middle"
                          fontSize="13"
                          fill="#D97706"
                        >
                          ★
                        </text>
                      )}
                      <text
                        x={cx}
                        y={cy + 10}
                        textAnchor="middle"
                        fontFamily="Changa, Alexandria, sans-serif"
                        fontWeight="900"
                        fontSize="30"
                        fill={textColor}
                        style={{ pointerEvents: 'none' }}
                      >
                        {boardLetters[idx]}
                      </text>
                    </g>
                  );
                })
              )}

              {/* 3. GLOWING ANIMATED WINNING PATH CONNECTOR */}
              {winningPath.length >= 2 && (
                <polyline
                  points={winningPath
                    .map((cellIdx) => {
                      const rr = Math.floor(cellIdx / 5);
                      const cc = cellIdx % 5;
                      const { cx, cy } = gridHexCenter(rr + 1, cc + 1);
                      return `${cx.toFixed(1)},${cy.toFixed(1)}`;
                    })
                    .join(' ')}
                  fill="none"
                  stroke="#FDE047"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray="10 8"
                  opacity="0.92"
                  filter="url(#winGlow)"
                  style={{ pointerEvents: 'none' }}
                />
              )}
            </svg>
          </div>

          <div className="mt-5 flex flex-wrap justify-center gap-3">
            {!owners.some((o) => o !== 0) && winner === 0 && (
              <button
                type="button"
                onClick={reshuffleBoardLetters}
                className="btn-ghost-arena inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black"
              >
                <Shuffle className="h-3.5 w-3.5 text-[#0D7C66]" />
                خلط الحروف عشوائياً
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                playTone('click');
                setManualEditMode((v) => !v);
                setEditingCellIdx(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border-[1.5px] border-[#151B26] px-4 py-2 text-xs font-black transition ${
                manualEditMode
                  ? 'bg-[#D97706] text-white shadow-[3px_3px_0px_#151B26]'
                  : 'bg-[#E6F7F2] text-[#0D7C66] hover:bg-[#C4EFE0]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              {manualEditMode ? 'إغلاق التعديل اليدوي' : 'تعديل خلية يدوياً (تصحيح خطأ)'}
            </button>
            <button type="button" onClick={() => setStep(1)} className="btn-ghost-arena rounded-xl px-4 py-2 text-xs font-black">
              إعدادات جديدة
            </button>
            <button type="button" onClick={() => setRulesModalOpen(true)} className="btn-mint rounded-xl px-4 py-2 text-xs font-black">
              تذكير بالقواعد
            </button>
          </div>
        </main>
      )}

      {/* Manual Cell Correction Modal */}
      {editingCellIdx !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#151B26]/65 p-4 backdrop-blur-sm"
          onClick={() => setEditingCellIdx(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border-2 border-[#151B26] bg-white p-6 shadow-[7px_7px_0px_#0D7C66] animate-pop-in text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-xl font-black text-[#151B26]">
              تصحيح خلية حرف «{boardLetters[editingCellIdx]}»
            </h3>
            <p className="mt-1 text-xs font-medium text-slate-600">
              اختر الجهة الصحيحة لهذه الخلية أو أعد فتحها للعب من جديد:
            </p>
            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={() => manualReassignCell(editingCellIdx, 1)}
                className="w-full rounded-xl border-[1.5px] border-[#151B26] py-3 text-sm font-black text-white shadow-[3px_3px_0px_#151B26]"
                style={{ backgroundColor: team1Color }}
              >
                تعيين لفريق «{displayTeam1}»
              </button>
              <button
                type="button"
                onClick={() => manualReassignCell(editingCellIdx, 2)}
                className="w-full rounded-xl border-[1.5px] border-[#151B26] py-3 text-sm font-black text-white shadow-[3px_3px_0px_#151B26]"
                style={{ backgroundColor: team2Color }}
              >
                تعيين لفريق «{displayTeam2}»
              </button>
              <button
                type="button"
                onClick={() => manualReassignCell(editingCellIdx, 0)}
                className="w-full btn-ghost-arena rounded-xl py-3 text-sm font-black"
              >
                إعادة فتح الخلية (بدون مالك)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= STEP 4: FULL-PAGE QUESTION STAGE ================= */}
      {step === 4 && activeCellIdx !== null && activeQuestion && (
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-between px-4 sm:px-8 py-6 sm:py-8 animate-pop-in">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl poster-card p-4">
            <div className="flex items-center gap-3.5">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="btn-ghost-arena inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black"
              >
                <ArrowRight className="h-4 w-4" />
                الرجوع للخلية
              </button>

              <div className="hex-cell flex h-14 w-12 items-center justify-center bg-[#C4EFE0] font-display text-2xl font-black text-[#151B26]">
                {boardLetters[activeCellIdx]}
              </div>
              <div>
                <div className="text-xs font-bold text-slate-600">
                  الإجابة تبدأ بحرف «{boardLetters[activeCellIdx]}»
                </div>
                <div className="text-sm font-black text-[#151B26]">{activeQuestion.catalogTitle}</div>
              </div>
            </div>

            <div
              className={`inline-flex items-center gap-2 rounded-xl border-[1.5px] border-[#151B26] px-4 py-2 font-display text-xl font-black shadow-[3px_3px_0px_#151B26] ${
                timerStage === 'steal'
                  ? 'bg-[#D6452D] text-white'
                  : timerStage === 'done'
                  ? 'bg-[#151B26] text-[#FDECE8]'
                  : 'bg-[#F7F4ED] text-[#151B26]'
              }`}
            >
              <Clock className="h-5 w-5" />
              <span>{secondsLeft} ث</span>
            </div>
          </div>

          <div className="my-6 flex-1 flex flex-col items-center justify-center rounded-3xl border-2 border-[#151B26] bg-white p-6 sm:p-10 text-center shadow-[8px_8px_0px_#151B26]">
            <div className="flex flex-wrap items-center justify-center gap-2 mb-5">
              <div className="inline-flex items-center gap-2 rounded-xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] px-4 py-1.5 text-xs sm:text-sm font-black">
                {buzzedTeam !== 0 ? (
                  <span className="text-[#0D7C66]">
                    ⚡ ضغط الجرس أولاً: <strong>{buzzedTeam === 1 ? displayTeam1 : displayTeam2}</strong>
                  </span>
                ) : timerStage === 'primary' ? (
                  <span className="text-[#151B26]">
                    وقت فريق: <strong className="text-[#0D7C66]">{currentTurn === 1 ? displayTeam1 : displayTeam2}</strong>
                  </span>
                ) : timerStage === 'steal' ? (
                  <span className="text-[#D6452D]">
                    ⚡ فرصة الخطف لفريق: <strong>{currentTurn === 1 ? displayTeam2 : displayTeam1}</strong>
                  </span>
                ) : (
                  <span className="text-[#D6452D]">انتهى الوقت بالكامل</span>
                )}
              </div>

              {goldenCells.includes(activeCellIdx) && (
                <div className="inline-flex items-center gap-1.5 rounded-xl border-[1.5px] border-[#D97706] bg-[#FEF3DC] px-3.5 py-1.5 text-xs font-black text-[#92400E]">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                  خلية ذهبية — الفائز يضمن أولوية اختيار الحرف القادم!
                </div>
              )}
            </div>

            <h1 className="font-display text-2xl sm:text-4xl lg:text-5xl font-black leading-[1.45] text-[#151B26] max-w-4xl">
              {activeQuestion.question}
            </h1>

            {/* LIVE SPEED BUZZER (جرس السرعة المباشر لكلا الفريقين) */}
            {!showAnswer && (
              <div className="mt-7 w-full max-w-2xl">
                {buzzedTeam === 0 ? (
                  <div className="rounded-2xl border-[1.5px] border-[#151B26]/20 bg-[#F7F4ED] p-3.5">
                    <div className="flex items-center justify-center gap-1.5 text-[11px] font-black text-slate-600 mb-2.5">
                      <Zap className="h-3.5 w-3.5 text-[#D97706]" />
                      <span>جرس السرعة (اضغط أو استخدم مفتاح ١ و ٢ في لوحة المفاتيح):</span>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          playTone('buzzer');
                          setBuzzedTeam(1);
                          setSecondsLeft(Math.min(12, Math.max(8, stealTimer)));
                        }}
                        className="rounded-xl border-2 border-[#151B26] py-3 px-4 text-sm sm:text-base font-black text-white shadow-[3px_3px_0px_#151B26] transition hover:-translate-y-0.5 flex items-center justify-center gap-2"
                        style={{ backgroundColor: team1Color }}
                      >
                        <Zap className="h-4 w-4" />
                        <span>جرس {displayTeam1} [١]</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          playTone('buzzer');
                          setBuzzedTeam(2);
                          setSecondsLeft(Math.min(12, Math.max(8, stealTimer)));
                        }}
                        className="rounded-xl border-2 border-[#151B26] py-3 px-4 text-sm sm:text-base font-black text-white shadow-[3px_3px_0px_#151B26] transition hover:-translate-y-0.5 flex items-center justify-center gap-2"
                        style={{ backgroundColor: team2Color }}
                      >
                        <Zap className="h-4 w-4" />
                        <span>جرس {displayTeam2} [٢]</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    className="rounded-2xl border-2 border-[#151B26] p-4 text-white shadow-[4px_4px_0px_#151B26] animate-pop-in"
                    style={{ backgroundColor: buzzedTeam === 1 ? team1Color : team2Color }}
                  >
                    <div className="text-sm sm:text-base font-black">
                      ⚡ الجرس مع فريق «{buzzedTeam === 1 ? displayTeam1 : displayTeam2}» الآن!
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => awardHexCell(buzzedTeam)}
                        className="rounded-xl border-[1.5px] border-[#151B26] bg-white px-4 py-2 text-xs font-black text-[#0D7C66] shadow-[2px_2px_0px_#151B26]"
                      >
                        ✅ إجابة صحيحة — يأخذ الخلية
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          playTone('wrong');
                          const otherTeam = buzzedTeam === 1 ? 2 : 1;
                          setBuzzedTeam(0);
                          setCurrentTurn(buzzedTeam);
                          setTimerStage('steal');
                          setSecondsLeft(stealTimer);
                          showToast(
                            `إجابة خاطئة — فرصة الخطف الآن لفريق «${otherTeam === 1 ? displayTeam1 : displayTeam2}» ⚡`,
                            'warning'
                          );
                        }}
                        className="rounded-xl border-[1.5px] border-[#151B26] bg-[#151B26] px-4 py-2 text-xs font-black text-white"
                      >
                        ❌ خاطئة ← خطف للخصم
                      </button>
                      <button
                        type="button"
                        onClick={() => setBuzzedTeam(0)}
                        className="rounded-xl border border-white/40 bg-black/20 px-3 py-2 text-xs font-bold text-white"
                      >
                        إلغاء الجرس
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {!showAnswer && (
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                {timerStage === 'primary' && buzzedTeam === 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      playTone('buzzer');
                      setTimerStage('steal');
                      setSecondsLeft(stealTimer);
                    }}
                    className="btn-coral inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-black"
                  >
                    <FastForward className="h-4 w-4" />
                    تخطي لفرصة الخطف
                  </button>
                )}
                <button
                  type="button"
                  onClick={swapCellQuestion}
                  className="btn-ghost-arena inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-black"
                >
                  <RefreshCw className="h-4 w-4" />
                  تبديل السؤال
                </button>
                {((currentTurn === 1 && teamPowers.t1ExtraTime) || (currentTurn === 2 && teamPowers.t2ExtraTime)) && (
                  <button
                    type="button"
                    onClick={() => {
                      playTone('click');
                      setSecondsLeft((s) => s + 15);
                      setTeamPowers((prev) =>
                        currentTurn === 1 ? { ...prev, t1ExtraTime: false } : { ...prev, t2ExtraTime: false }
                      );
                      showToast('⏳ تم تفعيل بطاقة الوقت الإضافي (+١٥ ثانية)!', 'info');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border-[1.5px] border-[#151B26] bg-[#FEF3DC] px-4 py-2.5 text-xs sm:text-sm font-black text-[#92400E] shadow-[3px_3px_0px_#151B26]"
                  >
                    <Plus className="h-4 w-4" />
                    بطاقة +١٥ث (مرة واحدة)
                  </button>
                )}
              </div>
            )}

            {!showAnswer ? (
              <div className="mt-9">
                <button
                  type="button"
                  onClick={() => {
                    playTone('click');
                    setShowAnswer(true);
                  }}
                  className="btn-mint inline-flex items-center gap-2.5 rounded-2xl px-12 py-4 text-base sm:text-lg font-black"
                >
                  <Eye className="h-5 w-5" />
                  كشف الإجابة
                </button>
              </div>
            ) : (
              <div className="mt-8 w-full max-w-3xl space-y-6 animate-pop-in">
                <div className="rounded-3xl border-2 border-[#151B26] bg-[#C4EFE0] px-6 py-6 shadow-[5px_5px_0px_#151B26]">
                  <div className="text-xs font-black text-[#0D7C66]">الإجابة الصحيحة</div>
                  <div className="mt-2 font-display text-3xl sm:text-4xl lg:text-5xl font-black text-[#151B26]">
                    {activeQuestion.answer}
                  </div>
                </div>

                <div>
                  <div className="text-sm font-black text-[#151B26] mb-3">
                    لمن تروح خلية حرف «{boardLetters[activeCellIdx]}»؟
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <button
                      type="button"
                      onClick={() => awardHexCell(1)}
                      className="rounded-2xl border-2 border-[#151B26] p-5 text-center font-display text-xl font-black text-white shadow-[4px_4px_0px_#151B26] transition hover:-translate-y-0.5 flex items-center justify-center gap-2"
                      style={{ backgroundColor: team1Color }}
                    >
                      <CheckCircle2 className="h-6 w-6" />
                      لصالح {displayTeam1}
                    </button>
                    <button
                      type="button"
                      onClick={() => awardHexCell(2)}
                      className="rounded-2xl border-2 border-[#151B26] p-5 text-center font-display text-xl font-black text-white shadow-[4px_4px_0px_#151B26] transition hover:-translate-y-0.5 flex items-center justify-center gap-2"
                      style={{ backgroundColor: team2Color }}
                    >
                      <CheckCircle2 className="h-6 w-6" />
                      لصالح {displayTeam2}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => awardHexCell(0)}
                    className="mt-3 btn-ghost-arena w-full inline-flex items-center justify-center gap-2 rounded-2xl py-3 text-sm font-black"
                  >
                    <XCircle className="h-4 w-4 text-[#D6452D]" />
                    تبقى الخلية مفتوحة (محد جاوب)
                  </button>
                </div>
              </div>
            )}
          </div>
        </main>
      )}

      {/* Rules Modal */}
      {rulesModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#151B26]/65 p-4 backdrop-blur-sm"
          onClick={() => setRulesModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border-2 border-[#151B26] bg-white p-6 shadow-[7px_7px_0px_#0D7C66] animate-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-black text-[#151B26]">قواعد سباق المسار</h3>
              <button type="button" onClick={() => setRulesModalOpen(false)} className="text-slate-600 hover:text-[#151B26]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <ul className="space-y-3 text-xs sm:text-sm font-medium leading-relaxed text-slate-700">
              <li>• لوحة خلية نحل متشابكة تحيط بها خلايا الحواف الملونة لكل فريق من الأعلى والأسفل ومن اليمين واليسار.</li>
              <li>• في النمط الكلاسيكي: يربط الفريق الأول خلايا حوافه المتقابلة قبل الخصم، وفي النمط الحر أي اتجاه متقابل يفوز!</li>
              <li>• ⭐ الخليتان الذهبيتان تمنحان الفائز بهما أولوية اختيار الحرف القادم مباشرة، وعدّاد المسار يوضح لك كم خطوة تفصلك عن الفوز!</li>
              <li>• ⚡ استخدم «جرس السرعة» داخل السؤال (بالضغط أو بمفتاحي ١ و ٢)، مع بطاقة +١٥ ثانية ووضع تصحيح الخلايا اليدوي في أي وقت.</li>
            </ul>
            <button type="button" onClick={() => setRulesModalOpen(false)} className="mt-6 w-full btn-mint rounded-xl py-2.5 text-xs font-black">
              جاهزين!
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
