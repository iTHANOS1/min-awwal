import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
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
  Globe,
  KeyRound,
  Smartphone,
  Send,
  Users,
  Trash2,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { CatalogCoverArt } from '../components/CatalogCoverArt';
import { RoomInviteBanner } from '../components/RoomInviteBanner';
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
import {
  type BrokerId,
  type ConnectionStatus,
  type RoomChannel,
  buildInviteUrl,
  clearRoomSession,
  connectRoomChannel,
  generateRoomCode,
  getRoomParamsFromLocation,
  getTabClientId,
  loadRoomSession,
  normalizeRoomCode,
  saveRoomSession,
} from '../utils/multiplayer';
import { clearTabState, loadTabState, saveTabState } from '../utils/tabSession';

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

interface OnlineLetterPlayer {
  id: string;
  clientId: string;
  name: string;
  team: 0 | 1 | 2; // 0 = Host Moderator / Spectator, 1 = Team 1, 2 = Team 2
}

interface LettersPublicState {
  roomCode: string;
  hostClientId: string;
  step: 1 | 2 | 3 | 4;
  onlinePlayers: OnlineLetterPlayer[];
  allowActiveTeamPick: boolean;
  team1Name: string;
  team2Name: string;
  team1Axis: 'vertical' | 'horizontal';
  freeDirectionMode: boolean;
  team1Color: string;
  team2Color: string;
  primaryTimer: number;
  stealTimer: number;
  selectedCatalogCount: number;
  boardLetters: string[];
  owners: (0 | 1 | 2)[];
  goldenCells: number[];
  currentTurn: 1 | 2;
  winner: 0 | 1 | 2;
  winningPath: number[];
  drawingFirst: boolean;
  teamPowers: { t1ExtraTime: boolean; t2ExtraTime: boolean };
  activeCellIdx: number | null;
  activeQuestionPublic: {
    id: string;
    letter: string;
    catalogId: string;
    catalogTitle: string;
    question: string;
    answer?: string;
  } | null;
  timerStage: 'primary' | 'steal' | 'done';
  secondsLeft: number;
  showAnswer: boolean;
  buzzedTeam: 0 | 1 | 2;
  buzzedByName: string;
  blockedBuzzTeam: 0 | 1 | 2;
  submittedAnswer: { playerName: string; team: 1 | 2; text: string } | null;
}

export const LettersGamePage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialLettersLocal = useMemo(() => {
    const { room } = getRoomParamsFromLocation(searchParams);
    if (room || searchParams.get('resume') || searchParams.get('mode') === 'online') return null;
    const saved = loadTabState<any>('letters_local_v1');
    const urlCatalogs = searchParams.get('catalogs') || '';
    if (!saved || (urlCatalogs && saved.catalogsKey !== urlCatalogs)) return null;
    if (saved.step > 1 || saved.boardLetters?.length || saved.team1Name || saved.team2Name) {
      return saved;
    }
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const {
    user,
    customLetterQuestions,
    savedRounds,
    saveRound,
    spendCredits,
    seenLetterIds,
    markLetterSeen,
    playTone,
    showToast,
  } = useApp();

  // Multiplayer room state
  const [tabClientId] = useState(() => getTabClientId('letters'));
  const [playMode, setPlayMode] = useState<'local' | 'online'>('local');
  const [networkRole, setNetworkRole] = useState<'host' | 'guest'>('host');
  const [roomCode, setRoomCode] = useState(() => generateRoomCode());
  const [activeBroker, setActiveBroker] = useState<BrokerId>('e');
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');
  const [onlinePlayers, setOnlinePlayers] = useState<OnlineLetterPlayer[]>([]);
  const [allowActiveTeamPick, setAllowActiveTeamPick] = useState(true);
  const [hostTeamChoice, setHostTeamChoice] = useState<0 | 1 | 2>(0); // 0 = Moderator/Host
  const [hostDisplayName, setHostDisplayName] = useState(() => user?.name || 'المضيف');

  // Guest Join Modal & Live State
  const [joinModalOpen, setJoinModalOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joinBroker, setJoinBroker] = useState<BrokerId>('e');
  const [joinName, setJoinName] = useState(() => user?.name || '');
  const [joinTeam, setJoinTeam] = useState<0 | 1 | 2>(1);
  const [guestSynced, setGuestSynced] = useState(false);
  const [guestState, setGuestState] = useState<LettersPublicState | null>(null);
  const [guestAnswerInput, setGuestAnswerInput] = useState('');

  // Steps: 1 = Setup, 2 = Catalogs, 3 = Live Board, 4 = Full-Page Question Stage
  const [step, setStep] = useState<1 | 2 | 3 | 4>(() => initialLettersLocal?.step || 1);
  const [roundId, setRoundId] = useState<string>(() => initialLettersLocal?.roundId || '');

  // Step 1
  const [team1Name, setTeam1Name] = useState<string>(() => initialLettersLocal?.team1Name || '');
  const [team2Name, setTeam2Name] = useState<string>(() => initialLettersLocal?.team2Name || '');
  const [team1Axis, setTeam1Axis] = useState<'vertical' | 'horizontal'>(
    () => initialLettersLocal?.team1Axis || 'vertical'
  );
  const [freeDirectionMode, setFreeDirectionMode] = useState<boolean>(
    () => Boolean(initialLettersLocal?.freeDirectionMode)
  );
  const [team1Color, setTeam1Color] = useState<string>(
    () => initialLettersLocal?.team1Color || TEAM_COLOR_PRESETS[0].team1
  );
  const [team2Color, setTeam2Color] = useState<string>(
    () => initialLettersLocal?.team2Color || TEAM_COLOR_PRESETS[0].team2
  );
  const [showCustomColors, setShowCustomColors] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(true);
  const [primaryTimer, setPrimaryTimer] = useState<number>(() => initialLettersLocal?.primaryTimer || 60);
  const [stealTimer, setStealTimer] = useState<number>(() => initialLettersLocal?.stealTimer || 10);
  const [rulesModalOpen, setRulesModalOpen] = useState(false);

  // Step 2 (Catalogs)
  const [selectedCatIds, setSelectedCatIds] = useState<string[]>(() =>
    initialLettersLocal?.selectedCatIds?.length
      ? initialLettersLocal.selectedCatIds
      : LETTER_CATALOGS.map((c) => c.id)
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'selected' | LetterCategoryGroup>('all');

  // Step 3 Live Board
  const [boardLetters, setBoardLetters] = useState<string[]>(
    () => initialLettersLocal?.boardLetters || []
  );
  const [owners, setOwners] = useState<(0 | 1 | 2)[]>(
    () => initialLettersLocal?.owners || Array(25).fill(0)
  );
  const [goldenCells, setGoldenCells] = useState<number[]>(
    () => initialLettersLocal?.goldenCells || pickTwoGoldenCells()
  );
  const [currentTurn, setCurrentTurn] = useState<1 | 2>(() => initialLettersLocal?.currentTurn || 1);
  const [winner, setWinner] = useState<0 | 1 | 2>(() => initialLettersLocal?.winner || 0);
  const [winningPath, setWinningPath] = useState<number[]>(
    () => initialLettersLocal?.winningPath || []
  );
  const [drawingFirst, setDrawingFirst] = useState(false);
  const [manualEditMode, setManualEditMode] = useState(false);
  const [editingCellIdx, setEditingCellIdx] = useState<number | null>(null);
  const [teamPowers, setTeamPowers] = useState<{ t1ExtraTime: boolean; t2ExtraTime: boolean }>(
    () => initialLettersLocal?.teamPowers || { t1ExtraTime: true, t2ExtraTime: true }
  );

  // Step 4 Question Arena & Buzzer
  const [activeCellIdx, setActiveCellIdx] = useState<number | null>(
    () => (initialLettersLocal?.activeCellIdx !== undefined ? initialLettersLocal.activeCellIdx : null)
  );
  const [activeQuestion, setActiveQuestion] = useState<LetterQuestion | null>(
    () => (initialLettersLocal?.activeQuestion !== undefined ? initialLettersLocal.activeQuestion : null)
  );
  const [timerStage, setTimerStage] = useState<'primary' | 'steal' | 'done'>(
    () => initialLettersLocal?.timerStage || 'primary'
  );
  const [secondsLeft, setSecondsLeft] = useState<number>(() => initialLettersLocal?.secondsLeft ?? 60);
  const [showAnswer, setShowAnswer] = useState<boolean>(() => Boolean(initialLettersLocal?.showAnswer));
  const [buzzedTeam, setBuzzedTeam] = useState<0 | 1 | 2>(() => initialLettersLocal?.buzzedTeam || 0);
  const [buzzedByName, setBuzzedByName] = useState<string>(() => initialLettersLocal?.buzzedByName || '');
  const [blockedBuzzTeam, setBlockedBuzzTeam] = useState<0 | 1 | 2>(
    () => initialLettersLocal?.blockedBuzzTeam || 0
  );
  const [submittedAnswer, setSubmittedAnswer] = useState<{
    playerName: string;
    team: 1 | 2;
    text: string;
  } | null>(null);

  const channelRef = useRef<RoomChannel | null>(null);
  const latestActionsRef = useRef<any>({});
  const hostStateRef = useRef<any>({});
  const lastGuestStateRef = useRef<LettersPublicState | null>(null);
  const modeOnlineCodeRef = useRef<string | null>(null);

  const isHost = playMode === 'local' || networkRole === 'host';
  const inviteUrl = buildInviteUrl('/games/letters/play', roomCode, activeBroker);

  const fullLetterBank = useMemo(
    () => [...customLetterQuestions, ...LETTER_QUESTIONS_BANK],
    [customLetterQuestions]
  );

  // Cleanup channel on unmount
  useEffect(() => {
    return () => {
      channelRef.current?.close();
      channelRef.current = null;
    };
  }, []);

  // Init from URL parameters (?room=CODE, ?catalogs=..., ?mode=online, ?resume=...)
  useEffect(() => {
    const resumeId = searchParams.get('resume');
    if (resumeId) {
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
        return;
      }
    }

    const catalogsParam = searchParams.get('catalogs');
    let chosenCatIds = selectedCatIds;
    if (catalogsParam) {
      const ids = catalogsParam
        .split(',')
        .filter((id) => LETTER_CATALOGS.some((c) => c.id === id));
      if (ids.length > 0) {
        chosenCatIds = ids;
        setSelectedCatIds(ids);
      }
    }

    const { room, broker } = getRoomParamsFromLocation(searchParams);
    if (room) {
      // 1. Check Host restore
      const savedHost = loadRoomSession<any>('letters', room, 'host');
      if (savedHost && savedHost.hostClientId === tabClientId) {
        setPlayMode('online');
        setNetworkRole('host');
        setRoomCode(room);
        setActiveBroker(savedHost.broker || broker);
        setStep(savedHost.step || 1);
        setOnlinePlayers(savedHost.onlinePlayers || []);
        setAllowActiveTeamPick(savedHost.allowActiveTeamPick ?? true);
        setTeam1Name(savedHost.team1Name || '');
        setTeam2Name(savedHost.team2Name || '');
        setTeam1Axis(savedHost.team1Axis || 'vertical');
        setFreeDirectionMode(Boolean(savedHost.freeDirectionMode));
        setTeam1Color(savedHost.team1Color || TEAM_COLOR_PRESETS[0].team1);
        setTeam2Color(savedHost.team2Color || TEAM_COLOR_PRESETS[0].team2);
        setPrimaryTimer(savedHost.primaryTimer || 60);
        setStealTimer(savedHost.stealTimer || 10);
        if (savedHost.selectedCatIds?.length) setSelectedCatIds(savedHost.selectedCatIds);
        setBoardLetters(savedHost.boardLetters || []);
        setOwners(savedHost.owners || Array(25).fill(0));
        setGoldenCells(savedHost.goldenCells || pickTwoGoldenCells());
        setCurrentTurn(savedHost.currentTurn || 1);
        setWinner(savedHost.winner || 0);
        setWinningPath(savedHost.winningPath || []);
        setDrawingFirst(Boolean(savedHost.drawingFirst));
        setTeamPowers(savedHost.teamPowers || { t1ExtraTime: true, t2ExtraTime: true });
        setActiveCellIdx(savedHost.activeCellIdx ?? null);
        setActiveQuestion(savedHost.activeQuestion || null);
        setTimerStage(savedHost.timerStage || 'primary');
        setSecondsLeft(savedHost.secondsLeft ?? 60);
        setShowAnswer(Boolean(savedHost.showAnswer));
        setBuzzedTeam(savedHost.buzzedTeam || 0);
        setBuzzedByName(savedHost.buzzedByName || '');
        setBlockedBuzzTeam(savedHost.blockedBuzzTeam || 0);
        setSubmittedAnswer(savedHost.submittedAnswer || null);
        if (savedHost.hostTeamChoice !== undefined) setHostTeamChoice(savedHost.hostTeamChoice);
        if (savedHost.hostDisplayName) setHostDisplayName(savedHost.hostDisplayName);
        setJoinModalOpen(false);
        return;
      }

      // 2. Check Guest restore
      const savedGuest = loadRoomSession<{ name: string; team: 0 | 1 | 2; broker?: BrokerId }>(
        'letters',
        room,
        'guest'
      );
      if (savedGuest) {
        const savedGuestView = loadRoomSession<LettersPublicState>(
          'letters',
          room,
          'guest_view' as any
        );
        setPlayMode('online');
        setNetworkRole('guest');
        setRoomCode(room);
        setActiveBroker(savedGuest.broker || broker);
        setJoinCode(room);
        setJoinName(savedGuest.name);
        setJoinTeam(savedGuest.team);
        setJoinModalOpen(false);
        if (savedGuestView) {
          lastGuestStateRef.current = savedGuestView;
          setGuestState(savedGuestView);
          setGuestSynced(true);
        }
        return;
      }

      // 3. New guest joining by URL
      setRoomCode(room);
      setActiveBroker(broker);
      setJoinCode(room);
      setJoinBroker(broker);
      setJoinModalOpen(true);
      return;
    }

    if (searchParams.get('mode') === 'online') {
      clearTabState('letters_local_v1');
      const code = modeOnlineCodeRef.current || generateRoomCode();
      modeOnlineCodeRef.current = code;
      saveRoomSession('letters', code, 'host', {
        hostClientId: tabClientId,
        broker: 'e',
        step: 1,
        selectedCatIds: chosenCatIds,
        onlinePlayers: [],
        allowActiveTeamPick: true,
      });
      setPlayMode('online');
      setNetworkRole('host');
      setRoomCode(code);
      setActiveBroker('e');
      setJoinModalOpen(false);
      setSearchParams({ room: code });
      return;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Derived Display Variables (Host vs Guest)
  const viewStep: 1 | 2 | 3 | 4 =
    networkRole === 'guest' && playMode === 'online' ? guestState?.step || 1 : step;
  const viewTeam1 =
    networkRole === 'guest' && playMode === 'online'
      ? guestState?.team1Name || 'الفريق الأول'
      : team1Name.trim() || 'الفريق الأول';
  const viewTeam2 =
    networkRole === 'guest' && playMode === 'online'
      ? guestState?.team2Name || 'الفريق الثاني'
      : team2Name.trim() || 'الفريق الثاني';
  const viewTeam1Axis: 'vertical' | 'horizontal' =
    networkRole === 'guest' && playMode === 'online'
      ? guestState?.team1Axis || 'vertical'
      : team1Axis;
  const viewTeam2Axis: 'vertical' | 'horizontal' = viewTeam1Axis === 'vertical' ? 'horizontal' : 'vertical';
  const viewFreeDirectionMode =
    networkRole === 'guest' && playMode === 'online'
      ? Boolean(guestState?.freeDirectionMode)
      : freeDirectionMode;
  const viewTeam1Color =
    networkRole === 'guest' && playMode === 'online'
      ? guestState?.team1Color || TEAM_COLOR_PRESETS[0].team1
      : team1Color;
  const viewTeam2Color =
    networkRole === 'guest' && playMode === 'online'
      ? guestState?.team2Color || TEAM_COLOR_PRESETS[0].team2
      : team2Color;
  const viewBoardLetters =
    networkRole === 'guest' && playMode === 'online' ? guestState?.boardLetters || [] : boardLetters;
  const viewOwners =
    networkRole === 'guest' && playMode === 'online' ? guestState?.owners || Array(25).fill(0) : owners;
  const viewGoldenCells =
    networkRole === 'guest' && playMode === 'online' ? guestState?.goldenCells || [] : goldenCells;
  const viewCurrentTurn: 1 | 2 =
    networkRole === 'guest' && playMode === 'online' ? guestState?.currentTurn || 1 : currentTurn;
  const viewWinner: 0 | 1 | 2 =
    networkRole === 'guest' && playMode === 'online' ? guestState?.winner || 0 : winner;
  const viewWinningPath =
    networkRole === 'guest' && playMode === 'online' ? guestState?.winningPath || [] : winningPath;
  const viewDrawingFirst =
    networkRole === 'guest' && playMode === 'online' ? Boolean(guestState?.drawingFirst) : drawingFirst;
  const viewTeamPowers =
    networkRole === 'guest' && playMode === 'online'
      ? guestState?.teamPowers || { t1ExtraTime: false, t2ExtraTime: false }
      : teamPowers;
  const viewActiveCellIdx =
    networkRole === 'guest' && playMode === 'online' ? guestState?.activeCellIdx ?? null : activeCellIdx;
  const viewActiveQuestion =
    networkRole === 'guest' && playMode === 'online'
      ? guestState?.activeQuestionPublic || null
      : activeQuestion;
  const viewTimerStage: 'primary' | 'steal' | 'done' =
    networkRole === 'guest' && playMode === 'online' ? guestState?.timerStage || 'primary' : timerStage;
  const viewSecondsLeft =
    networkRole === 'guest' && playMode === 'online' ? guestState?.secondsLeft ?? 60 : secondsLeft;
  const viewShowAnswer =
    networkRole === 'guest' && playMode === 'online' ? Boolean(guestState?.showAnswer) : showAnswer;
  const viewBuzzedTeam: 0 | 1 | 2 =
    networkRole === 'guest' && playMode === 'online' ? guestState?.buzzedTeam || 0 : buzzedTeam;
  const viewBuzzedByName =
    networkRole === 'guest' && playMode === 'online' ? guestState?.buzzedByName || '' : buzzedByName;
  const viewBlockedBuzzTeam: 0 | 1 | 2 =
    networkRole === 'guest' && playMode === 'online'
      ? guestState?.blockedBuzzTeam || 0
      : blockedBuzzTeam;
  const viewSubmittedAnswer =
    networkRole === 'guest' && playMode === 'online'
      ? guestState?.submittedAnswer || null
      : submittedAnswer;
  const viewOnlinePlayers =
    networkRole === 'guest' && playMode === 'online' ? guestState?.onlinePlayers || [] : onlinePlayers;
  const viewAllowActiveTeamPick =
    networkRole === 'guest' && playMode === 'online'
      ? Boolean(guestState?.allowActiveTeamPick)
      : allowActiveTeamPick;

  const myPlayerRecord = viewOnlinePlayers.find((p) => p.clientId === tabClientId) || null;
  const myTeam: 0 | 1 | 2 = myPlayerRecord
    ? myPlayerRecord.team
    : networkRole === 'host'
    ? hostTeamChoice
    : joinTeam;

  const team1StepsToWin = useMemo(() => {
    if (viewFreeDirectionMode) {
      return Math.min(
        shortestStepsForAxis(viewOwners, 1, 'vertical'),
        shortestStepsForAxis(viewOwners, 1, 'horizontal')
      );
    }
    return shortestStepsForAxis(viewOwners, 1, viewTeam1Axis);
  }, [viewOwners, viewFreeDirectionMode, viewTeam1Axis]);

  const team2StepsToWin = useMemo(() => {
    if (viewFreeDirectionMode) {
      return Math.min(
        shortestStepsForAxis(viewOwners, 2, 'vertical'),
        shortestStepsForAxis(viewOwners, 2, 'horizontal')
      );
    }
    return shortestStepsForAxis(viewOwners, 2, viewTeam2Axis);
  }, [viewOwners, viewFreeDirectionMode, viewTeam2Axis]);

  // Broadcast Host Public State + Persist Host Snapshot
  const broadcastLettersState = useCallback(() => {
    if (playMode !== 'online' || networkRole !== 'host') return;
    const payload: LettersPublicState = {
      roomCode,
      hostClientId: tabClientId,
      step,
      onlinePlayers,
      allowActiveTeamPick,
      team1Name: team1Name.trim() || 'الفريق الأول',
      team2Name: team2Name.trim() || 'الفريق الثاني',
      team1Axis,
      freeDirectionMode,
      team1Color,
      team2Color,
      primaryTimer,
      stealTimer,
      selectedCatalogCount: selectedCatIds.length,
      boardLetters,
      owners,
      goldenCells,
      currentTurn,
      winner,
      winningPath,
      drawingFirst,
      teamPowers,
      activeCellIdx,
      activeQuestionPublic: activeQuestion
        ? {
            id: activeQuestion.id,
            letter: activeQuestion.letter,
            catalogId: activeQuestion.catalogId,
            catalogTitle: activeQuestion.catalogTitle,
            question: activeQuestion.question,
            // Only reveal answer over network once `showAnswer` is flipped ON!
            ...(showAnswer ? { answer: activeQuestion.answer } : {}),
          }
        : null,
      timerStage,
      secondsLeft,
      showAnswer,
      buzzedTeam,
      buzzedByName,
      blockedBuzzTeam,
      submittedAnswer,
    };
    channelRef.current?.send('LETTERS_STATE', payload, 'host');
    saveRoomSession('letters', roomCode, 'host', {
      hostClientId: tabClientId,
      broker: activeBroker,
      step,
      onlinePlayers,
      allowActiveTeamPick,
      team1Name,
      team2Name,
      team1Axis,
      freeDirectionMode,
      team1Color,
      team2Color,
      primaryTimer,
      stealTimer,
      selectedCatIds,
      boardLetters,
      owners,
      goldenCells,
      currentTurn,
      winner,
      winningPath,
      teamPowers,
      activeCellIdx,
      activeQuestion,
      timerStage,
      secondsLeft,
      showAnswer,
      buzzedTeam,
      buzzedByName,
      blockedBuzzTeam,
      submittedAnswer,
      drawingFirst,
      hostTeamChoice,
      hostDisplayName,
    });
  }, [
    playMode,
    networkRole,
    roomCode,
    tabClientId,
    activeBroker,
    step,
    onlinePlayers,
    allowActiveTeamPick,
    team1Name,
    team2Name,
    team1Axis,
    freeDirectionMode,
    team1Color,
    team2Color,
    primaryTimer,
    stealTimer,
    selectedCatIds,
    boardLetters,
    owners,
    goldenCells,
    currentTurn,
    winner,
    winningPath,
    drawingFirst,
    teamPowers,
    activeCellIdx,
    activeQuestion,
    timerStage,
    secondsLeft,
    showAnswer,
    buzzedTeam,
    buzzedByName,
    blockedBuzzTeam,
    submittedAnswer,
  ]);

  // Connect Room Transport when in Online Mode
  useEffect(() => {
    if (playMode !== 'online' || !roomCode) return;

    channelRef.current?.close();
    const channel = connectRoomChannel({
      game: 'letters',
      roomCode,
      role: networkRole,
      clientId: tabClientId,
      preferredBroker: activeBroker,
      onStatus: (st, br) => {
        setConnectionStatus(st);
        setActiveBroker(br);
        if (st === 'connected' && networkRole === 'guest') {
          const saved = loadRoomSession<{ name: string; team: 0 | 1 | 2 }>('letters', roomCode, 'guest');
          if (saved) {
            channel.send('LETTERS_JOIN', { name: saved.name, team: saved.team }, 'guest');
          } else {
            channel.send('LETTERS_SYNC_REQ', {}, 'guest');
          }
        }
        if (st === 'connected' && networkRole === 'host') {
          latestActionsRef.current.broadcastNow?.();
        }
      },
      onMessage: (env) => {
        if (networkRole === 'host') {
          latestActionsRef.current.handleHostMessage?.(env);
        } else if (env.type === 'LETTERS_STATE') {
          const incoming = env.payload as LettersPublicState;
          const prev = lastGuestStateRef.current;
          lastGuestStateRef.current = incoming;
          setGuestState(incoming);
          setGuestSynced(true);
          if (prev?.buzzedTeam === 0 && incoming.buzzedTeam !== 0) {
            playTone('buzzer');
          }
          if (prev?.winner === 0 && incoming.winner !== 0) {
            playTone('win');
          }
          if (prev?.activeCellIdx !== incoming.activeCellIdx) {
            setGuestAnswerInput('');
          }
        } else if (env.type === 'LETTERS_KICKED') {
          const { targetClientId } = env.payload as { targetClientId: string };
          if (targetClientId === tabClientId) {
            clearRoomSession('letters', roomCode, 'guest');
            setGuestState(null);
            setPlayMode('local');
            setSearchParams({});
            showToast('تمت إزالتك من الغرفة.', 'warning');
          }
        }
      },
    });

    channelRef.current = channel;
    return () => {
      channel.close();
      if (channelRef.current === channel) channelRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playMode, networkRole, roomCode]);

  useEffect(() => {
    if (playMode === 'online' && networkRole === 'host') {
      broadcastLettersState();
    }
  }, [playMode, networkRole, broadcastLettersState]);

  // Auto-retry Guest Join/Sync every 2.5s until Host state arrives
  useEffect(() => {
    if (
      playMode !== 'online' ||
      networkRole !== 'guest' ||
      guestSynced ||
      connectionStatus !== 'connected' ||
      !roomCode
    ) {
      return;
    }
    const sendRetry = () => {
      const saved = loadRoomSession<{ name: string; team: 0 | 1 | 2 }>('letters', roomCode, 'guest');
      if (saved) {
        channelRef.current?.send('LETTERS_JOIN', { name: saved.name, team: saved.team }, 'guest');
      } else {
        channelRef.current?.send('LETTERS_SYNC_REQ', {}, 'guest');
      }
    };
    const iv = setInterval(sendRetry, 2500);
    return () => clearInterval(iv);
  }, [playMode, networkRole, guestSynced, connectionStatus, roomCode]);

  // Persist Guest View for instant refresh recovery
  useEffect(() => {
    if (playMode !== 'online' || networkRole !== 'guest' || !roomCode || !guestState) return;
    saveRoomSession('letters', roomCode, 'guest_view' as any, guestState);
  }, [playMode, networkRole, roomCode, guestState]);

  // Persist Local Mode state on every step/board/question change so refresh never kicks user back
  useEffect(() => {
    if (
      playMode !== 'local' ||
      getRoomParamsFromLocation(searchParams).room ||
      searchParams.get('mode') === 'online'
    ) {
      return;
    }
    saveTabState('letters_local_v1', {
      catalogsKey: searchParams.get('catalogs') || '',
      step,
      roundId,
      team1Name,
      team2Name,
      team1Axis,
      freeDirectionMode,
      team1Color,
      team2Color,
      primaryTimer,
      stealTimer,
      selectedCatIds,
      boardLetters,
      owners,
      goldenCells,
      currentTurn,
      winner,
      winningPath,
      teamPowers,
      activeCellIdx,
      activeQuestion,
      timerStage,
      secondsLeft,
      showAnswer,
      buzzedTeam,
      buzzedByName,
      blockedBuzzTeam,
    });
  }, [
    playMode,
    searchParams,
    step,
    roundId,
    team1Name,
    team2Name,
    team1Axis,
    freeDirectionMode,
    team1Color,
    team2Color,
    primaryTimer,
    stealTimer,
    selectedCatIds,
    boardLetters,
    owners,
    goldenCells,
    currentTurn,
    winner,
    winningPath,
    teamPowers,
    activeCellIdx,
    activeQuestion,
    timerStage,
    secondsLeft,
    showAnswer,
    buzzedTeam,
    buzzedByName,
    blockedBuzzTeam,
  ]);

  // Countdown tick on Step 4 (Host controls clock; broadcasts every 3s & low seconds)
  useEffect(() => {
    if (!isHost || step !== 4 || activeCellIdx === null || showAnswer || timerStage === 'done') return;
    if (secondsLeft <= 0) {
      if (timerStage === 'primary') {
        playTone('buzzer');
        setTimerStage('steal');
        setSecondsLeft(stealTimer);
        setBuzzedTeam(0);
        setBuzzedByName('');
        setBlockedBuzzTeam(0);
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
  }, [isHost, step, activeCellIdx, showAnswer, timerStage, secondsLeft, stealTimer, playTone, showToast]);

  useEffect(() => {
    if (playMode === 'online' && networkRole === 'host' && step === 4) {
      if (secondsLeft % 3 === 0 || secondsLeft <= 6) {
        broadcastLettersState();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft]);

  // Trigger buzzer (local keyboard 1/2 OR online Spacebar / UI tap)
  const triggerBuzzAction = useCallback(
    (team: 1 | 2, byName: string) => {
      if (playMode === 'online' && networkRole === 'guest') {
        channelRef.current?.send('LETTERS_BUZZ', { team, name: byName }, 'guest');
        return;
      }
      if (step !== 4 || showAnswer || buzzedTeam !== 0 || blockedBuzzTeam === team) return;
      playTone('buzzer');
      setBuzzedTeam(team);
      setBuzzedByName(byName);
      setSecondsLeft(Math.min(12, Math.max(8, stealTimer)));
      showToast(`⚡ ضغط الجرس أولاً: «${byName}» (${team === 1 ? team1Name.trim() || 'الفريق الأول' : team2Name.trim() || 'الفريق الثاني'})!`, 'info');
    },
    [playMode, networkRole, step, showAnswer, buzzedTeam, blockedBuzzTeam, stealTimer, playTone, showToast, team1Name, team2Name]
  );

  useEffect(() => {
    if (viewStep !== 4 || viewShowAnswer || viewBuzzedTeam !== 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (playMode === 'local') {
        if (e.key === '1') {
          triggerBuzzAction(1, viewTeam1);
        } else if (e.key === '2') {
          triggerBuzzAction(2, viewTeam2);
        }
      } else if (e.key === ' ' && (myTeam === 1 || myTeam === 2) && viewBlockedBuzzTeam !== myTeam) {
        e.preventDefault();
        triggerBuzzAction(myTeam, myPlayerRecord?.name || (myTeam === 1 ? viewTeam1 : viewTeam2));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    viewStep,
    viewShowAnswer,
    viewBuzzedTeam,
    playMode,
    myTeam,
    viewBlockedBuzzTeam,
    myPlayerRecord,
    viewTeam1,
    viewTeam2,
    triggerBuzzAction,
  ]);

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
      title: `${team1Name.trim() || 'الفريق الأول'} ضد ${team2Name.trim() || 'الفريق الثاني'}`,
      team1Name: team1Name.trim() || 'الفريق الأول',
      team2Name: team2Name.trim() || 'الفريق الثاني',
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
    setBuzzedByName('');
    setBlockedBuzzTeam(0);
    setSubmittedAnswer(null);
    setWinner(0);
    setWinningPath([]);
    setManualEditMode(false);
    setEditingCellIdx(null);
    setActiveCellIdx(null);
    setActiveQuestion(null);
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
          `القرعة منحت البداية لفريق «${first === 1 ? team1Name.trim() || 'الفريق الأول' : team2Name.trim() || 'الفريق الثاني'}»!`,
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
    const t2Axis: 'vertical' | 'horizontal' = team1Axis === 'vertical' ? 'horizontal' : 'vertical';
    if (freeDirectionMode) {
      return (
        findPathForAxis(nextOwners, team, 'vertical') ||
        findPathForAxis(nextOwners, team, 'horizontal')
      );
    }
    const axis = team === 1 ? team1Axis : t2Axis;
    return findPathForAxis(nextOwners, team, axis);
  };

  const openHexCell = (idx: number) => {
    if (playMode === 'online' && networkRole === 'guest') {
      if (
        allowActiveTeamPick &&
        myTeam === viewCurrentTurn &&
        viewWinner === 0 &&
        !viewDrawingFirst &&
        viewOwners[idx] === 0
      ) {
        channelRef.current?.send('LETTERS_PICK_CELL', { idx, team: myTeam }, 'guest');
      }
      return;
    }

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
    setBuzzedByName('');
    setBlockedBuzzTeam(0);
    setSubmittedAnswer(null);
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
        newOwner === 1 ? team1Name.trim() || 'الفريق الأول' : newOwner === 2 ? team2Name.trim() || 'الفريق الثاني' : 'مفتوحة (بدون مالك)'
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
    setBuzzedByName('');
    setBlockedBuzzTeam(0);
    setSubmittedAnswer(null);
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
          `⭐ خلية ذهبية! فاز بها فريق «${team === 1 ? team1Name.trim() || 'الفريق الأول' : team2Name.trim() || 'الفريق الثاني'}» واحتفظ بأولوية اختيار الحرف القادم!`,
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
    setBuzzedByName('');
    setBlockedBuzzTeam(0);
    setSubmittedAnswer(null);
    setStep(3);
    persistLetters(nextOwners, nextTurn, nextWinner);
  };

  // Wire up inbound Host messages (Ref prevents stale closures)
  hostStateRef.current = {
    step,
    drawingFirst,
    winner,
    owners,
    currentTurn,
    showAnswer,
    buzzedTeam,
    blockedBuzzTeam,
    stealTimer,
    allowActiveTeamPick,
    onlinePlayers,
  };

  latestActionsRef.current.broadcastNow = broadcastLettersState;
  latestActionsRef.current.handleHostMessage = (env: { senderId: string; type: string; payload: any }) => {
    const st = hostStateRef.current;

    if (env.type === 'LETTERS_JOIN') {
      const { name, team } = env.payload as { name: string; team: 0 | 1 | 2 };
      const existing = st.onlinePlayers.find((p: OnlineLetterPlayer) => p.clientId === env.senderId);
      setOnlinePlayers((prev) => {
        const idx = prev.findIndex((p) => p.clientId === env.senderId);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], name, team };
          return next;
        }
        return [...prev, { id: `lp-${env.senderId}`, clientId: env.senderId, name, team }];
      });
      if (!existing) {
        playTone('correct');
        showToast(`🟢 انضم «${name}» لغرفة خلية الحروف!`, 'success');
      }
      setTimeout(() => latestActionsRef.current.broadcastNow?.(), 60);
      return;
    }

    if (env.type === 'LETTERS_SYNC_REQ') {
      latestActionsRef.current.broadcastNow?.();
      return;
    }

    if (env.type === 'LETTERS_PICK_CELL' && st.step === 3 && st.allowActiveTeamPick) {
      const { idx, team } = env.payload as { idx: number; team: 1 | 2 };
      if (
        team === st.currentTurn &&
        st.winner === 0 &&
        !st.drawingFirst &&
        idx >= 0 &&
        idx < 25 &&
        st.owners[idx] === 0
      ) {
        openHexCell(idx);
      }
      return;
    }

    if (env.type === 'LETTERS_BUZZ' && st.step === 4) {
      const { team, name } = env.payload as { team: 1 | 2; name: string };
      if (!st.showAnswer && st.buzzedTeam === 0 && st.blockedBuzzTeam !== team && (team === 1 || team === 2)) {
        triggerBuzzAction(team, name || (team === 1 ? 'فريق ١' : 'فريق ٢'));
      }
      return;
    }

    if (env.type === 'LETTERS_SUBMIT_TEXT' && st.step === 4) {
      const { playerName, team, text } = env.payload as { playerName: string; team: 1 | 2; text: string };
      if (text?.trim()) {
        playTone('click');
        setSubmittedAnswer({ playerName, team, text: text.trim() });
      }
    }
  };

  // Switch between Local & Online Hosting
  const enableOnlineHostMode = () => {
    playTone('click');
    clearTabState('letters_local_v1');
    const code = roomCode && playMode === 'online' ? roomCode : generateRoomCode();
    saveRoomSession('letters', code, 'host', {
      hostClientId: tabClientId,
      broker: 'e',
      step,
      selectedCatIds,
      onlinePlayers,
      allowActiveTeamPick,
    });
    setPlayMode('online');
    setNetworkRole('host');
    setRoomCode(code);
    setActiveBroker('e');
    setJoinModalOpen(false);
    setSearchParams({ room: code });
  };

  const switchToLocalMode = () => {
    playTone('click');
    channelRef.current?.close();
    clearRoomSession('letters', roomCode);
    clearRoomSession('letters', roomCode, 'guest_view' as any);
    setPlayMode('local');
    setNetworkRole('host');
    setGuestState(null);
    setSearchParams({});
  };

  const updateHostPlayerPresence = (team: 0 | 1 | 2) => {
    playTone('click');
    setHostTeamChoice(team);
    const cleanName = hostDisplayName.trim() || 'المضيف';
    setOnlinePlayers((prev) => {
      const filtered = prev.filter((p) => p.clientId !== tabClientId);
      if (team === 0) return filtered;
      return [{ id: `lp-${tabClientId}`, clientId: tabClientId, name: cleanName, team }, ...filtered];
    });
  };

  const handleGuestJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = normalizeRoomCode(joinCode);
    const cleanName = joinName.trim();
    if (!cleanCode || cleanCode.length < 4 || !cleanName) {
      showToast('أدخل رمز الغرفة واسمك أولاً.', 'warning');
      return;
    }
    playTone('correct');
    clearTabState('letters_local_v1');
    saveRoomSession('letters', cleanCode, 'guest', {
      name: cleanName,
      team: joinTeam,
      broker: joinBroker,
    });
    setPlayMode('online');
    setNetworkRole('guest');
    setRoomCode(cleanCode);
    setActiveBroker(joinBroker);
    setGuestSynced(false);
    setGuestState(null);
    setJoinModalOpen(false);
    setSearchParams(joinBroker !== 'e' ? { room: cleanCode, b: joinBroker } : { room: cleanCode });

    channelRef.current?.send('LETTERS_JOIN', { name: cleanName, team: joinTeam }, 'guest');
    showToast(`جاري الدخول لغرفة ${cleanCode} باسم «${cleanName}»...`, 'info');
  };

  const submitGuestTypedAnswer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestAnswerInput.trim() || myTeam === 0) return;
    playTone('click');
    const txt = guestAnswerInput.trim();
    setGuestAnswerInput('');
    if (networkRole === 'guest') {
      channelRef.current?.send(
        'LETTERS_SUBMIT_TEXT',
        { playerName: myPlayerRecord?.name || joinName, team: myTeam, text: txt },
        'guest'
      );
    } else {
      setSubmittedAnswer({
        playerName: myPlayerRecord?.name || hostDisplayName,
        team: myTeam,
        text: txt,
      });
    }
  };

  // Edge bar colors dynamically follow chosen axis!
  const topBottomColor = viewTeam1Axis === 'vertical' ? viewTeam1Color : viewTeam2Color;
  const leftRightColor = viewTeam1Axis === 'vertical' ? viewTeam2Color : viewTeam1Color;

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar variant="game" />

      {/* Online Multiplayer Invite Banner */}
      {playMode === 'online' && (
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 pt-5">
          <RoomInviteBanner
            roomCode={roomCode}
            inviteUrl={inviteUrl}
            gameTitle="خلية الحروف (سباق المسار)"
            status={connectionStatus}
            role={networkRole}
            onlineCount={Math.max(1, viewOnlinePlayers.length + (networkRole === 'host' && hostTeamChoice === 0 ? 1 : 0))}
            compact={viewStep === 3 || viewStep === 4}
            onSyncRequest={() => channelRef.current?.send('LETTERS_SYNC_REQ', {}, 'guest')}
            onCopySuccess={(msg) => showToast(msg, 'success')}
          />
        </div>
      )}

      {/* GUEST WAITING ROOM VIEW DURING SETUP (STEPS 1 & 2) */}
      {playMode === 'online' && networkRole === 'guest' && (viewStep === 1 || viewStep === 2) && (
        <main className="mx-auto w-full max-w-4xl flex-1 px-4 sm:px-6 py-8">
          {!guestSynced ? (
            <div className="rounded-3xl poster-card p-8 text-center animate-pop-in">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-[#151B26] bg-[#E6F7F2] text-[#0D7C66]">
                <Globe className="h-7 w-7 animate-spin" />
              </div>
              <h2 className="mt-4 font-display text-2xl font-black text-[#151B26]">
                جاري الربط بغرفة خلية الحروف ({roomCode})...
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm font-bold text-slate-600">
                يتم الاتصال بمضيف الغرفة ومزامنة اللاعبين والكتالوجات الآن.
              </p>
              <div className="mt-5 flex justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const saved = loadRoomSession<{ name: string; team: 0 | 1 | 2 }>(
                      'letters',
                      roomCode,
                      'guest'
                    );
                    if (saved) {
                      channelRef.current?.send('LETTERS_JOIN', { name: saved.name, team: saved.team }, 'guest');
                    } else {
                      channelRef.current?.send('LETTERS_SYNC_REQ', {}, 'guest');
                    }
                    showToast('تم إرسال طلب تحديث للمضيف...', 'info');
                  }}
                  className="btn-mint rounded-xl px-5 py-2.5 text-xs font-black"
                >
                  تحديث الاتصال
                </button>
                <button type="button" onClick={switchToLocalMode} className="btn-ghost-arena rounded-xl px-5 py-2.5 text-xs font-black">
                  مغادرة الغرفة
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-3xl poster-card p-6 sm:p-8 space-y-6 animate-pop-in">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#151B26]/10 pb-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#E6F7F2] border border-[#0D7C66] px-3 py-1 text-xs font-black text-[#0A6656]">
                    صالة انتظار سباق المسار أونلاين
                  </span>
                  <h1 className="mt-2 font-display text-2xl sm:text-3xl font-black text-[#151B26]">
                    بانتظار المضيف لبدء خلية الحروف...
                  </h1>
                  <p className="mt-1 text-xs font-bold text-slate-600">
                    المضيف يجهّز الآن الأسماء وكتالوجات الأسئلة ({guestState?.selectedCatalogCount || 71} كتالوجاً). ستبدأ اللوحة على شاشتك تلقائياً!
                  </p>
                </div>
                <button type="button" onClick={switchToLocalMode} className="btn-ghost-arena rounded-xl px-4 py-2 text-xs font-black text-rose-700">
                  مغادرة الغرفة
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border-2 border-[#151B26] p-4 bg-[#F7F4ED]">
                  <div className="flex items-center gap-2 mb-3">
                    <span className="hex-cell h-7 w-6" style={{ backgroundColor: viewTeam1Color }} />
                    <span className="text-sm font-black text-[#151B26]">{viewTeam1}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {viewOnlinePlayers
                      .filter((p) => p.team === 1)
                      .map((p) => (
                        <span
                          key={p.id}
                          className="rounded-lg border border-[#151B26]/20 bg-white px-3 py-1 text-xs font-black text-[#151B26]"
                        >
                          {p.name} {p.clientId === tabClientId && '(أنت)'}
                        </span>
                      ))}
                    {viewOnlinePlayers.filter((p) => p.team === 1).length === 0 && (
                      <span className="text-xs font-bold text-slate-400">لا يوجد لاعبون منضمون بعد</span>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border-2 border-[#151B26] p-4 bg-[#F7F4ED]">
                  <div className="flex items-center gap-2 mb-3">
                    <span className="hex-cell h-7 w-6" style={{ backgroundColor: viewTeam2Color }} />
                    <span className="text-sm font-black text-[#151B26]">{viewTeam2}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {viewOnlinePlayers
                      .filter((p) => p.team === 2)
                      .map((p) => (
                        <span
                          key={p.id}
                          className="rounded-lg border border-[#151B26]/20 bg-white px-3 py-1 text-xs font-black text-[#151B26]"
                        >
                          {p.name} {p.clientId === tabClientId && '(أنت)'}
                        </span>
                      ))}
                    {viewOnlinePlayers.filter((p) => p.team === 2).length === 0 && (
                      <span className="text-xs font-bold text-slate-400">لا يوجد لاعبون منضمون بعد</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      )}

      {/* HOST / LOCAL SETUP WIZARD HEADER (STEPS 1 & 2) */}
      {isHost && (step === 1 || step === 2) && (
        <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 pt-5">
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
                <span>إعداد الغرفة والفريقين</span>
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

      {/* ================= STEP 1 (HOST OR LOCAL) ================= */}
      {isHost && step === 1 && (
        <main className="mx-auto w-full max-w-4xl flex-1 px-4 sm:px-6 pt-6 pb-16 space-y-6">
          {/* Play Mode Switcher: Online Multiplayer vs Join Room vs Local */}
          <section className="rounded-2xl poster-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-black text-[#151B26]">
                  سباق المسار <span className="text-[#D6452D]">(خلية الحروف)</span>
                </h1>
                <p className="mt-1 text-xs sm:text-sm font-medium text-slate-600">
                  العبوها جماعياً أونلاين عبر رابط الدعوة المباشر (جرس سرعة حي على جوال كل لاعب!) أو محلياً على جهاز واحد.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={enableOnlineHostMode}
                className={`rounded-2xl border-2 p-4 text-right transition ${
                  playMode === 'online'
                    ? 'border-[#0D7C66] bg-[#E6F7F2] shadow-[4px_4px_0px_#151B26]'
                    : 'border-[#151B26]/25 bg-[#F7F4ED] hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Globe className="h-5 w-5 text-[#0D7C66]" />
                  {playMode === 'online' && (
                    <span className="rounded bg-[#0D7C66] px-2 py-0.5 text-[10px] font-black text-white">
                      مفعّل
                    </span>
                  )}
                </div>
                <div className="mt-2 text-sm font-black text-[#151B26]">غرفة أونلاين (مضيف) 🌐</div>
                <div className="mt-0.5 text-[11px] font-bold text-slate-600">
                  أنشئ رابط غرفة وأرسله لأصدقائك للعب بأجهزتهم
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  playTone('click');
                  setJoinModalOpen(true);
                }}
                className="rounded-2xl border-2 border-[#151B26]/25 bg-[#F7F4ED] hover:bg-white p-4 text-right transition"
              >
                <KeyRound className="h-5 w-5 text-[#D6452D]" />
                <div className="mt-2 text-sm font-black text-[#151B26]">انضم لغرفة برمز 🔑</div>
                <div className="mt-0.5 text-[11px] font-bold text-slate-600">
                  لديك رمز أو رابط غرفة؟ ادخل كلاعب مع فريقك فوراً
                </div>
              </button>

              <button
                type="button"
                onClick={switchToLocalMode}
                className={`rounded-2xl border-2 p-4 text-right transition ${
                  playMode === 'local'
                    ? 'border-[#7C3AED] bg-[#EDE8F5] shadow-[4px_4px_0px_#151B26]'
                    : 'border-[#151B26]/25 bg-[#F7F4ED] hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Smartphone className="h-5 w-5 text-[#7C3AED]" />
                  {playMode === 'local' && (
                    <span className="rounded bg-[#7C3AED] px-2 py-0.5 text-[10px] font-black text-white">
                      مفعّل
                    </span>
                  )}
                </div>
                <div className="mt-2 text-sm font-black text-[#151B26]">لعب محلي (جهاز واحد) 📱</div>
                <div className="mt-0.5 text-[11px] font-bold text-slate-600">
                  جميع اللاعبين على نفس الشاشة بدون إنترنت
                </div>
              </button>
            </div>

            {/* Online Lobby Players & Host Participation Bar */}
            {playMode === 'online' && (
              <div className="pt-4 border-t border-[#151B26]/10 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-black text-[#151B26]">
                    <Users className="h-4 w-4 text-[#0D7C66]" />
                    <span>اللاعبون المتصلون بالرابط ({onlinePlayers.length}):</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-slate-500">دورك كمضيف:</span>
                    {[
                      { t: 0 as const, label: '🎙️ مذيع / حكم فقط' },
                      { t: 1 as const, label: `⚡ ألعب مع ${team1Name.trim() || 'فريق ١'}` },
                      { t: 2 as const, label: `⚡ ألعب مع ${team2Name.trim() || 'فريق ٢'}` },
                    ].map((opt) => (
                      <button
                        key={opt.t}
                        type="button"
                        onClick={() => updateHostPlayerPresence(opt.t)}
                        className={`rounded-lg border border-[#151B26] px-2.5 py-1 text-[11px] font-black transition ${
                          hostTeamChoice === opt.t ? 'bg-[#0D7C66] text-white' : 'bg-[#F7F4ED] text-[#151B26]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {hostTeamChoice !== 0 && (
                  <div className="flex items-center gap-2 max-w-xs">
                    <input
                      type="text"
                      value={hostDisplayName}
                      onChange={(e) => {
                        setHostDisplayName(e.target.value);
                        setOnlinePlayers((prev) =>
                          prev.map((p) =>
                            p.clientId === tabClientId ? { ...p, name: e.target.value || 'المضيف' } : p
                          )
                        );
                      }}
                      placeholder="اسمك على الجرس..."
                      className="flex-1 rounded-xl border border-[#151B26] bg-[#F7F4ED] px-3 py-1.5 text-xs font-black"
                    />
                  </div>
                )}

                {onlinePlayers.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {onlinePlayers.map((p) => (
                      <span
                        key={p.id}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#151B26] px-3 py-1 text-xs font-black text-white shadow-[2px_2px_0px_#151B26]"
                        style={{
                          backgroundColor: p.team === 1 ? team1Color : p.team === 2 ? team2Color : '#334155',
                        }}
                      >
                        <span>
                          {p.name} ({p.team === 1 ? viewTeam1 : p.team === 2 ? viewTeam2 : 'متفرج'})
                        </span>
                        {p.clientId !== tabClientId && (
                          <button
                            type="button"
                            onClick={() => {
                              channelRef.current?.send('LETTERS_KICKED', { targetClientId: p.clientId }, 'host');
                              setOnlinePlayers((prev) => prev.filter((x) => x.id !== p.id));
                            }}
                            className="hover:opacity-75"
                            title="إزالة"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-[#0D7C66]/40 bg-[#F7F4ED] px-4 py-2.5 text-xs font-bold text-slate-600">
                    انسخ رابط الدعوة بالأعلى وأرسله لأصدقائك — بمجرد دخولهم واختيار فريقهم سيظهرون هنا تلقائياً!
                  </div>
                )}

                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={allowActiveTeamPick}
                    onChange={(e) => setAllowActiveTeamPick(e.target.checked)}
                    className="h-4 w-4 accent-[#0D7C66]"
                  />
                  <span>السماح للاعبي الفريق صاحب الدور بالضغط على الحروف واختيارها من جوالاتهم</span>
                </label>
              </div>
            )}
          </section>

          {/* Team Names & Directions */}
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
                  {team1Axis === 'vertical' ? (
                    <MoveHorizontal className="h-4 w-4" />
                  ) : (
                    <MoveVertical className="h-4 w-4" />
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
                ) : team1Axis !== 'vertical' ? (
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
          <div className="rounded-2xl poster-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
          <section className="rounded-2xl poster-card overflow-hidden">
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
                        <input
                          type="color"
                          value={team1Color}
                          onChange={(e) => setTeam1Color(e.target.value)}
                          className="h-8 w-10 cursor-pointer rounded bg-transparent"
                        />
                      </label>
                      <label className="flex items-center gap-2.5 text-[#151B26] font-black">
                        <span>لون الفريق ٢:</span>
                        <input
                          type="color"
                          value={team2Color}
                          onChange={(e) => setTeam2Color(e.target.value)}
                          className="h-8 w-10 cursor-pointer rounded bg-transparent"
                        />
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
                      onChange={(e) =>
                        setPrimaryTimer(Math.max(5, Math.min(300, Number(e.target.value) || 60)))
                      }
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
                      onChange={(e) =>
                        setStealTimer(Math.max(1, Math.min(60, Number(e.target.value) || 10)))
                      }
                      className="w-full rounded-xl border-[1.5px] border-[#151B26] bg-white py-2.5 text-center text-base font-black text-[#151B26] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            )}
          </section>

          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                playTone('click');
                setStep(2);
              }}
              className="btn-mint inline-flex items-center gap-2 rounded-xl px-8 py-3.5 text-sm sm:text-base font-black"
            >
              <span>التالي · اختيار الكتالوجات ({selectedCatIds.length}/{LETTER_CATALOGS.length})</span>
              <ArrowLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={startBoardRound}
              className="btn-coral inline-flex items-center gap-2 rounded-xl px-7 py-3.5 text-sm sm:text-base font-black"
            >
              <span>انطلاق سريع الآن ⚡</span>
              <ArrowLeft className="h-4 w-4" />
            </button>
          </div>
        </main>
      )}

      {/* ================= STEP 2: 71 REAL-PHOTO CATALOGS (HOST) ================= */}
      {isHost && step === 2 && (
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
                العودة لإعداد الغرفة والفريقين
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
                  {filteredCatalogs.length} كتالوج ظاهر ·{' '}
                  <strong className="text-[#1A1526]">المحدد: {selectedCatIds.length}</strong>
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
                  تغطية كاملة لـ ٢٨ حرفاً عربياً مع نظام منع التكرار {playMode === 'online' ? '· متزامن أونلاين مع جميع المتصلين' : ''}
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

      {/* ================= STEP 3: AUTHENTIC INTERLOCKING 7x7 HONEYCOMB BOARD (SYNCED FOR ALL!) ================= */}
      {viewStep === 3 && (isHost || guestSynced) && (
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 py-6">
          <div className="grid grid-cols-1 md:grid-cols-3 items-stretch gap-3.5 mb-5">
            {/* Team 1 Header Card */}
            <div
              onClick={() => isHost && setCurrentTurn(1)}
              role={isHost ? 'button' : undefined}
              tabIndex={isHost ? 0 : undefined}
              onKeyDown={(e) => isHost && e.key === 'Enter' && setCurrentTurn(1)}
              className={`${isHost ? 'cursor-pointer' : ''} rounded-2xl border-[1.5px] border-[#151B26] bg-white p-4 transition flex flex-col justify-between ${
                viewCurrentTurn === 1
                  ? 'shadow-[5px_5px_0px_#0D7C66] -translate-y-0.5 ring-3 ring-[#0D7C66]'
                  : 'shadow-[3px_3px_0px_#151B26] opacity-90'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span
                    className="hex-cell flex h-9 w-8 items-center justify-center text-white"
                    style={{ backgroundColor: viewTeam1Color }}
                  >
                    {viewTeam1Axis === 'vertical' ? (
                      <MoveVertical className="h-4 w-4" />
                    ) : (
                      <MoveHorizontal className="h-4 w-4" />
                    )}
                  </span>
                  <div>
                    <div className="text-sm font-black text-[#151B26]">
                      {viewTeam1} {myTeam === 1 && playMode === 'online' && <span className="text-[10px] text-[#0D7C66]">(فريقك)</span>}
                    </div>
                    <div className="text-[11px] font-bold text-slate-600">
                      {viewFreeDirectionMode
                        ? 'مسار حر'
                        : viewTeam1Axis === 'vertical'
                        ? 'أعلى ↕ أسفل'
                        : 'يمين ↔ يسار'}
                    </div>
                  </div>
                </div>
                <div className="font-display text-3xl font-black text-[#151B26]">
                  {viewOwners.filter((o) => o === 1).length}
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

            {/* Center Turn Box */}
            <div className="rounded-2xl border-[1.5px] border-[#151B26] bg-[#151B26] p-4 text-center text-white shadow-[4px_4px_0px_#0D7C66] flex flex-col justify-center">
              {viewDrawingFirst ? (
                <div className="flex items-center justify-center gap-2 text-sm font-black text-[#C4EFE0]">
                  <Dices className="h-5 w-5 animate-spin" />
                  <span>جاري سحب القرعة...</span>
                </div>
              ) : viewWinner !== 0 ? (
                <div className="space-y-1">
                  <div className="text-base font-black text-[#C4EFE0]">
                    🏆 فاز فريق {viewWinner === 1 ? viewTeam1 : viewTeam2}!
                  </div>
                  {isHost && (
                    <button
                      type="button"
                      onClick={startBoardRound}
                      className="text-xs font-black text-[#FDECE8] hover:underline"
                    >
                      جولة جديدة بحروف عشوائية
                    </button>
                  )}
                </div>
              ) : (
                <div>
                  <div className="text-[11px] font-bold text-slate-400">دور اختيار الحرف الآن</div>
                  <div className="mt-1 text-base font-black text-[#C4EFE0]">
                    {viewCurrentTurn === 1 ? viewTeam1 : viewTeam2}
                  </div>
                  <div className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
                    <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                    <span>
                      {playMode === 'online' && !isHost
                        ? viewAllowActiveTeamPick && myTeam === viewCurrentTurn
                          ? 'دور فريقك — اضغط أي حرف للبدء!'
                          : 'متزامن لحظياً مع الغرفة'
                        : 'خليتان ذهبيتان على اللوحة'}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Team 2 Header Card */}
            <div
              onClick={() => isHost && setCurrentTurn(2)}
              role={isHost ? 'button' : undefined}
              tabIndex={isHost ? 0 : undefined}
              onKeyDown={(e) => isHost && e.key === 'Enter' && setCurrentTurn(2)}
              className={`${isHost ? 'cursor-pointer' : ''} rounded-2xl border-[1.5px] border-[#151B26] bg-white p-4 transition flex flex-col justify-between ${
                viewCurrentTurn === 2
                  ? 'shadow-[5px_5px_0px_#D6452D] -translate-y-0.5 ring-3 ring-[#D6452D]'
                  : 'shadow-[3px_3px_0px_#151B26] opacity-90'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span
                    className="hex-cell flex h-9 w-8 items-center justify-center text-white"
                    style={{ backgroundColor: viewTeam2Color }}
                  >
                    {viewTeam2Axis === 'vertical' ? (
                      <MoveVertical className="h-4 w-4" />
                    ) : (
                      <MoveHorizontal className="h-4 w-4" />
                    )}
                  </span>
                  <div>
                    <div className="text-sm font-black text-[#151B26]">
                      {viewTeam2} {myTeam === 2 && playMode === 'online' && <span className="text-[10px] text-[#D6452D]">(فريقك)</span>}
                    </div>
                    <div className="text-[11px] font-bold text-slate-600">
                      {viewFreeDirectionMode
                        ? 'مسار حر'
                        : viewTeam2Axis === 'vertical'
                        ? 'أعلى ↕ أسفل'
                        : 'يمين ↔ يسار'}
                    </div>
                  </div>
                </div>
                <div className="font-display text-3xl font-black text-[#151B26]">
                  {viewOwners.filter((o) => o === 2).length}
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

          {isHost && manualEditMode && (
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

          {viewWinner !== 0 && (
            <div className="mb-6 rounded-2xl border-2 border-[#151B26] bg-[#C4EFE0] p-5 shadow-[5px_5px_0px_#151B26] flex flex-col sm:flex-row items-center justify-between gap-4 animate-pop-in">
              <div className="flex items-center gap-3">
                <Trophy className="h-9 w-9 text-[#0D7C66] shrink-0" />
                <div>
                  <h2 className="text-xl font-black text-[#151B26]">
                    مبروك لفريق «{viewWinner === 1 ? viewTeam1 : viewTeam2}» إكمال المسار!
                  </h2>
                  <p className="text-xs font-bold text-slate-700">المسار الفائز مضيء الآن عبر الخلايا المتصلة.</p>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                {isHost && (
                  <button type="button" onClick={startBoardRound} className="btn-ink rounded-xl px-5 py-2.5 text-xs font-black">
                    جولة جديدة
                  </button>
                )}
                <Link to="/arena" className="btn-ghost-arena rounded-xl px-4 py-2.5 text-xs font-black">
                  ساحة الألعاب
                </Link>
              </div>
            </div>
          )}

          {/* AUTHENTIC 7x7 INTERLOCKING HONEYCOMB HEXAGONAL ARENA */}
          <div className="relative mx-auto max-w-[660px] rounded-3xl border-2 border-[#151B26] bg-white p-3 sm:p-6 shadow-[7px_7px_0px_#151B26]">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-2 text-[11px] font-black">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5 text-[#151B26]">
                  <span className="hex-cell inline-block h-4 w-3.5" style={{ backgroundColor: topBottomColor }} />
                  {viewFreeDirectionMode ? 'خلايا الإطار الذهبي (مسار حر)' : 'خلايا الأعلى والأسفل'}
                </span>
                {!viewFreeDirectionMode && (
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

              {/* Top Border Row */}
              {[0, 1, 2, 3, 4, 5].map((gc) => {
                const { cx, cy } = gridHexCenter(0, gc);
                const verts = hexVerts(cx, cy, HEX_R - 1.5);
                const innerVerts = hexVerts(cx, cy, HEX_R - 7);
                const isLeftCorner = gc === 0;
                const isRightCorner = gc === 5;
                const fillTB = viewFreeDirectionMode ? '#D97706' : topBottomColor;
                const fillLR = viewFreeDirectionMode ? '#1E293B' : leftRightColor;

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
                    <polygon points={pts(verts)} fill={fillTB} stroke="#151B26" strokeWidth="3" strokeLinejoin="round" />
                    <polygon points={pts(innerVerts)} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />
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

              {/* Bottom Border Row */}
              {[0, 1, 2, 3, 4, 5].map((gc) => {
                const { cx, cy } = gridHexCenter(6, gc);
                const verts = hexVerts(cx, cy, HEX_R - 1.5);
                const innerVerts = hexVerts(cx, cy, HEX_R - 7);
                const isLeftCorner = gc === 0;
                const isRightCorner = gc === 5;
                const fillTB = viewFreeDirectionMode ? '#D97706' : topBottomColor;
                const fillLR = viewFreeDirectionMode ? '#1E293B' : leftRightColor;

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
                    <polygon points={pts(verts)} fill={fillTB} stroke="#151B26" strokeWidth="3" strokeLinejoin="round" />
                    <polygon points={pts(innerVerts)} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />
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

              {/* Left & Right Border Columns */}
              {[1, 2, 3, 4, 5].map((gr) =>
                [0, 6].map((gc) => {
                  const { cx, cy } = gridHexCenter(gr, gc);
                  const verts = hexVerts(cx, cy, HEX_R - 1.5);
                  const innerVerts = hexVerts(cx, cy, HEX_R - 7);
                  const fillLR = viewFreeDirectionMode ? '#1E293B' : leftRightColor;
                  const isLeft = gc === 0;
                  return (
                    <g key={`side-${gr}-${gc}`}>
                      <polygon points={pts(verts)} fill={fillLR} stroke="#151B26" strokeWidth="3" strokeLinejoin="round" />
                      <polygon points={pts(innerVerts)} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />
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

              {/* 5x5 Playable Hexagons */}
              {[0, 1, 2, 3, 4].map((r) =>
                [0, 1, 2, 3, 4].map((c) => {
                  const idx = r * 5 + c;
                  const { cx, cy } = gridHexCenter(r + 1, c + 1);
                  const verts = hexVerts(cx, cy, HEX_R - 1.5);
                  const innerVerts = hexVerts(cx, cy, HEX_R - 6.5);
                  const owner = viewOwners[idx];
                  const isWinCell = viewWinningPath.includes(idx);
                  const isGolden = viewGoldenCells.includes(idx) && owner === 0;

                  const guestCanClick =
                    playMode === 'online' &&
                    networkRole === 'guest' &&
                    viewAllowActiveTeamPick &&
                    myTeam === viewCurrentTurn &&
                    owner === 0 &&
                    viewWinner === 0 &&
                    !viewDrawingFirst;

                  const hostCanClick = isHost && (manualEditMode || (owner === 0 && viewWinner === 0 && !viewDrawingFirst));
                  const canClick = hostCanClick || guestCanClick;

                  const fill =
                    owner === 1
                      ? viewTeam1Color
                      : owner === 2
                      ? viewTeam2Color
                      : isGolden
                      ? '#FFFBEB'
                      : '#F7F4ED';
                  const strokeCol = isWinCell
                    ? '#FBBF24'
                    : manualEditMode && isHost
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
                      aria-label={`خلية حرف ${viewBoardLetters[idx]}`}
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
                        strokeWidth={isWinCell ? '5' : manualEditMode && isHost ? '4' : '3.2'}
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
                        <text x={cx} y={cy - 22} textAnchor="middle" fontSize="13" fill="#D97706">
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
                        {viewBoardLetters[idx]}
                      </text>
                    </g>
                  );
                })
              )}

              {/* Glowing Winning Path */}
              {viewWinningPath.length >= 2 && (
                <polyline
                  points={viewWinningPath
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
            {isHost ? (
              <>
                {!viewOwners.some((o) => o !== 0) && viewWinner === 0 && (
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
              </>
            ) : (
              <button type="button" onClick={switchToLocalMode} className="btn-ghost-arena rounded-xl px-4 py-2 text-xs font-black text-rose-700">
                مغادرة الغرفة
              </button>
            )}
            <button type="button" onClick={() => setRulesModalOpen(true)} className="btn-mint rounded-xl px-4 py-2 text-xs font-black">
              تذكير بالقواعد
            </button>
          </div>
        </main>
      )}

      {/* Manual Cell Correction Modal (Host) */}
      {isHost && editingCellIdx !== null && (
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
                تعيين لفريق «{viewTeam1}»
              </button>
              <button
                type="button"
                onClick={() => manualReassignCell(editingCellIdx, 2)}
                className="w-full rounded-xl border-[1.5px] border-[#151B26] py-3 text-sm font-black text-white shadow-[3px_3px_0px_#151B26]"
                style={{ backgroundColor: team2Color }}
              >
                تعيين لفريق «{viewTeam2}»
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

      {/* ================= STEP 4: FULL-PAGE QUESTION STAGE + SYNCED MULTIPLAYER BUZZER ================= */}
      {viewStep === 4 && viewActiveCellIdx !== null && viewActiveQuestion && (
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-between px-4 sm:px-8 py-6 sm:py-8 animate-pop-in">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl poster-card p-4">
            <div className="flex items-center gap-3.5">
              {isHost && (
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="btn-ghost-arena inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black"
                >
                  <ArrowRight className="h-4 w-4" />
                  الرجوع للخلية
                </button>
              )}

              <div className="hex-cell flex h-14 w-12 items-center justify-center bg-[#C4EFE0] font-display text-2xl font-black text-[#151B26]">
                {viewBoardLetters[viewActiveCellIdx]}
              </div>
              <div>
                <div className="text-xs font-bold text-slate-600">
                  الإجابة تبدأ بحرف «{viewBoardLetters[viewActiveCellIdx]}»
                </div>
                <div className="text-sm font-black text-[#151B26]">{viewActiveQuestion.catalogTitle}</div>
              </div>
            </div>

            <div
              className={`inline-flex items-center gap-2 rounded-xl border-[1.5px] border-[#151B26] px-4 py-2 font-display text-xl font-black shadow-[3px_3px_0px_#151B26] ${
                viewTimerStage === 'steal'
                  ? 'bg-[#D6452D] text-white'
                  : viewTimerStage === 'done'
                  ? 'bg-[#151B26] text-[#FDECE8]'
                  : 'bg-[#F7F4ED] text-[#151B26]'
              }`}
            >
              <Clock className="h-5 w-5" />
              <span>{viewSecondsLeft} ث</span>
            </div>
          </div>

          <div className="my-6 flex-1 flex flex-col items-center justify-center rounded-3xl border-2 border-[#151B26] bg-white p-6 sm:p-10 text-center shadow-[8px_8px_0px_#151B26]">
            <div className="flex flex-wrap items-center justify-center gap-2 mb-5">
              <div className="inline-flex items-center gap-2 rounded-xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] px-4 py-1.5 text-xs sm:text-sm font-black">
                {viewBuzzedTeam !== 0 ? (
                  <span className="text-[#0D7C66]">
                    ⚡ ضغط الجرس أولاً:{' '}
                    <strong>
                      {viewBuzzedByName
                        ? `${viewBuzzedByName} (${viewBuzzedTeam === 1 ? viewTeam1 : viewTeam2})`
                        : viewBuzzedTeam === 1
                        ? viewTeam1
                        : viewTeam2}
                    </strong>
                  </span>
                ) : viewTimerStage === 'primary' ? (
                  <span className="text-[#151B26]">
                    وقت فريق:{' '}
                    <strong className="text-[#0D7C66]">{viewCurrentTurn === 1 ? viewTeam1 : viewTeam2}</strong>
                  </span>
                ) : viewTimerStage === 'steal' ? (
                  <span className="text-[#D6452D]">
                    ⚡ فرصة الخطف لفريق:{' '}
                    <strong>{viewCurrentTurn === 1 ? viewTeam2 : viewTeam1}</strong>
                  </span>
                ) : (
                  <span className="text-[#D6452D]">انتهى الوقت بالكامل</span>
                )}
              </div>

              {viewGoldenCells.includes(viewActiveCellIdx) && (
                <div className="inline-flex items-center gap-1.5 rounded-xl border-[1.5px] border-[#D97706] bg-[#FEF3DC] px-3.5 py-1.5 text-xs font-black text-[#92400E]">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                  خلية ذهبية — الفائز يضمن أولوية اختيار الحرف القادم!
                </div>
              )}
            </div>

            <h1 className="font-display text-2xl sm:text-4xl lg:text-5xl font-black leading-[1.45] text-[#151B26] max-w-4xl">
              {viewActiveQuestion.question}
            </h1>

            {/* Live Submitted Typed Answer Bubble */}
            {viewSubmittedAnswer && !viewShowAnswer && (
              <div className="mt-5 rounded-2xl border-2 border-[#0D7C66] bg-[#E6F7F2] px-5 py-3 text-sm font-black text-[#0A6656] animate-pop-in">
                💬 إجابة «{viewSubmittedAnswer.playerName}»: <strong className="text-[#151B26] text-base">{viewSubmittedAnswer.text}</strong>
              </div>
            )}

            {/* LIVE SPEED BUZZER (Local 1/2 OR Remote Player Phone Buzzer!) */}
            {!viewShowAnswer && (
              <div className="mt-7 w-full max-w-2xl">
                {viewBuzzedTeam === 0 ? (
                  playMode === 'online' && (myTeam === 1 || myTeam === 2) ? (
                    <div className="rounded-2xl border-[1.5px] border-[#151B26]/20 bg-[#F7F4ED] p-4">
                      <button
                        type="button"
                        disabled={viewBlockedBuzzTeam === myTeam}
                        onClick={() =>
                          triggerBuzzAction(
                            myTeam,
                            myPlayerRecord?.name || (myTeam === 1 ? viewTeam1 : viewTeam2)
                          )
                        }
                        className="w-full rounded-2xl border-2 border-[#151B26] py-5 px-6 text-lg sm:text-xl font-black text-white shadow-[5px_5px_0px_#151B26] transition hover:-translate-y-0.5 active:translate-y-0.5 disabled:opacity-40 flex items-center justify-center gap-3"
                        style={{ backgroundColor: myTeam === 1 ? viewTeam1Color : viewTeam2Color }}
                      >
                        <Zap className="h-6 w-6 animate-pulse" />
                        <span>
                          {viewBlockedBuzzTeam === myTeam
                            ? 'انتهت محاولة فريقك — بانتظار الخصم للخطف'
                            : `⚡ اضغط الجرس للإجابة (${myTeam === 1 ? viewTeam1 : viewTeam2}) [مسافة]`}
                        </span>
                      </button>

                      {isHost && (
                        <div className="mt-3 pt-3 border-t border-[#151B26]/10 flex items-center justify-center gap-2 text-[11px] font-bold text-slate-600">
                          <span>أو جرس يدوي للمضيف:</span>
                          <button
                            type="button"
                            onClick={() => triggerBuzzAction(1, viewTeam1)}
                            className="rounded-lg border border-[#151B26] px-2.5 py-1 text-white"
                            style={{ backgroundColor: viewTeam1Color }}
                          >
                            {viewTeam1}
                          </button>
                          <button
                            type="button"
                            onClick={() => triggerBuzzAction(2, viewTeam2)}
                            className="rounded-lg border border-[#151B26] px-2.5 py-1 text-white"
                            style={{ backgroundColor: viewTeam2Color }}
                          >
                            {viewTeam2}
                          </button>
                        </div>
                      )}
                    </div>
                  ) : isHost ? (
                    <div className="rounded-2xl border-[1.5px] border-[#151B26]/20 bg-[#F7F4ED] p-3.5">
                      <div className="flex items-center justify-center gap-1.5 text-[11px] font-black text-slate-600 mb-2.5">
                        <Zap className="h-3.5 w-3.5 text-[#D97706]" />
                        <span>
                          {playMode === 'online'
                            ? 'جرس السرعة الحي (يضغط اللاعبون من أجهزتهم أو استخدم الأزرار هنا):'
                            : 'جرس السرعة (اضغط أو استخدم مفتاح ١ و ٢ في لوحة المفاتيح):'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => triggerBuzzAction(1, viewTeam1)}
                          className="rounded-xl border-2 border-[#151B26] py-3 px-4 text-sm sm:text-base font-black text-white shadow-[3px_3px_0px_#151B26] transition hover:-translate-y-0.5 flex items-center justify-center gap-2"
                          style={{ backgroundColor: viewTeam1Color }}
                        >
                          <Zap className="h-4 w-4" />
                          <span>جرس {viewTeam1} [١]</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => triggerBuzzAction(2, viewTeam2)}
                          className="rounded-xl border-2 border-[#151B26] py-3 px-4 text-sm sm:text-base font-black text-white shadow-[3px_3px_0px_#151B26] transition hover:-translate-y-0.5 flex items-center justify-center gap-2"
                          style={{ backgroundColor: viewTeam2Color }}
                        >
                          <Zap className="h-4 w-4" />
                          <span>جرس {viewTeam2} [٢]</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-[#151B26]/20 bg-[#F7F4ED] p-4 text-xs font-bold text-slate-600">
                      👁️ وضع المتفرج — بانتظار أسرع لاعب يضغط الجرس للإجابة!
                    </div>
                  )
                ) : (
                  /* SOMEONE HAS BUZZED IN! */
                  <div
                    className="rounded-2xl border-2 border-[#151B26] p-4 text-white shadow-[4px_4px_0px_#151B26] animate-pop-in space-y-3"
                    style={{ backgroundColor: viewBuzzedTeam === 1 ? viewTeam1Color : viewTeam2Color }}
                  >
                    <div className="text-sm sm:text-base font-black">
                      ⚡ الجرس مع{' '}
                      {viewBuzzedByName
                        ? `«${viewBuzzedByName}» (${viewBuzzedTeam === 1 ? viewTeam1 : viewTeam2})`
                        : `فريق «${viewBuzzedTeam === 1 ? viewTeam1 : viewTeam2}»`}{' '}
                      الآن!
                    </div>

                    {/* Optional quick text answer input if this user's team holds the buzzer in online mode */}
                    {playMode === 'online' && myTeam === viewBuzzedTeam && !isHost && (
                      <form onSubmit={submitGuestTypedAnswer} className="flex gap-2 max-w-md mx-auto">
                        <input
                          type="text"
                          value={guestAnswerInput}
                          onChange={(e) => setGuestAnswerInput(e.target.value)}
                          placeholder="اكتب إجابتك للمضيف (اختياري)..."
                          className="flex-1 rounded-xl border border-[#151B26] bg-white px-3 py-2 text-xs font-black text-[#151B26] placeholder:text-slate-400 focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="rounded-xl border border-[#151B26] bg-[#151B26] px-3.5 py-2 text-xs font-black text-white"
                        >
                          <Send className="h-3.5 w-3.5" />
                        </button>
                      </form>
                    )}

                    {isHost && (
                      <div className="flex flex-wrap items-center justify-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => awardHexCell(viewBuzzedTeam)}
                          className="rounded-xl border-[1.5px] border-[#151B26] bg-white px-4 py-2 text-xs font-black text-[#0D7C66] shadow-[2px_2px_0px_#151B26]"
                        >
                          ✅ إجابة صحيحة — يأخذ الخلية
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            playTone('wrong');
                            const otherTeam = viewBuzzedTeam === 1 ? 2 : 1;
                            const failedTeam = viewBuzzedTeam;
                            setBuzzedTeam(0);
                            setBuzzedByName('');
                            setBlockedBuzzTeam(failedTeam);
                            setCurrentTurn(failedTeam);
                            setTimerStage('steal');
                            setSecondsLeft(stealTimer);
                            showToast(
                              `إجابة خاطئة — فرصة الخطف الآن لفريق «${otherTeam === 1 ? viewTeam1 : viewTeam2}» ⚡`,
                              'warning'
                            );
                          }}
                          className="rounded-xl border-[1.5px] border-[#151B26] bg-[#151B26] px-4 py-2 text-xs font-black text-white"
                        >
                          ❌ خاطئة ← خطف للخصم
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setBuzzedTeam(0);
                            setBuzzedByName('');
                          }}
                          className="rounded-xl border border-white/40 bg-black/20 px-3 py-2 text-xs font-bold text-white"
                        >
                          إلغاء الجرس
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {isHost && !viewShowAnswer && (
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                {viewTimerStage === 'primary' && viewBuzzedTeam === 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      playTone('buzzer');
                      setTimerStage('steal');
                      setSecondsLeft(stealTimer);
                      setBlockedBuzzTeam(0);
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
                {((viewCurrentTurn === 1 && viewTeamPowers.t1ExtraTime) ||
                  (viewCurrentTurn === 2 && viewTeamPowers.t2ExtraTime)) && (
                  <button
                    type="button"
                    onClick={() => {
                      playTone('click');
                      setSecondsLeft((s) => s + 15);
                      setTeamPowers((prev) =>
                        viewCurrentTurn === 1
                          ? { ...prev, t1ExtraTime: false }
                          : { ...prev, t2ExtraTime: false }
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

            {!viewShowAnswer ? (
              isHost && (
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
              )
            ) : (
              <div className="mt-8 w-full max-w-3xl space-y-6 animate-pop-in">
                <div className="rounded-3xl border-2 border-[#151B26] bg-[#C4EFE0] px-6 py-6 shadow-[5px_5px_0px_#151B26]">
                  <div className="text-xs font-black text-[#0D7C66]">الإجابة الصحيحة</div>
                  <div className="mt-2 font-display text-3xl sm:text-4xl lg:text-5xl font-black text-[#151B26]">
                    {viewActiveQuestion.answer}
                  </div>
                </div>

                {isHost && (
                  <div>
                    <div className="text-sm font-black text-[#151B26] mb-3">
                      لمن تروح خلية حرف «{viewBoardLetters[viewActiveCellIdx]}»؟
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <button
                        type="button"
                        onClick={() => awardHexCell(1)}
                        className="rounded-2xl border-2 border-[#151B26] p-5 text-center font-display text-xl font-black text-white shadow-[4px_4px_0px_#151B26] transition hover:-translate-y-0.5 flex items-center justify-center gap-2"
                        style={{ backgroundColor: viewTeam1Color }}
                      >
                        <CheckCircle2 className="h-6 w-6" />
                        لصالح {viewTeam1}
                      </button>
                      <button
                        type="button"
                        onClick={() => awardHexCell(2)}
                        className="rounded-2xl border-2 border-[#151B26] p-5 text-center font-display text-xl font-black text-white shadow-[4px_4px_0px_#151B26] transition hover:-translate-y-0.5 flex items-center justify-center gap-2"
                        style={{ backgroundColor: viewTeam2Color }}
                      >
                        <CheckCircle2 className="h-6 w-6" />
                        لصالح {viewTeam2}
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
                )}
              </div>
            )}
          </div>
        </main>
      )}

      {/* Join Online Room Modal */}
      {joinModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#151B26]/70 p-4 backdrop-blur-sm"
          onClick={() => setJoinModalOpen(false)}
        >
          <form
            onSubmit={handleGuestJoinSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border-2 border-[#151B26] bg-white p-6 shadow-[8px_8px_0px_#0D7C66] animate-pop-in"
          >
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-display text-xl font-black text-[#151B26]">
                انضم لغرفة خلية الحروف ⚡
              </h2>
              <button
                type="button"
                onClick={() => setJoinModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#151B26]/20 bg-[#F7F4ED] text-[#151B26]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-black text-[#151B26] mb-1.5">رمز الغرفة</label>
                <input
                  type="text"
                  dir="ltr"
                  value={joinCode}
                  onChange={(e) => setJoinCode(normalizeRoomCode(e.target.value))}
                  placeholder="A B C 2 3 4"
                  maxLength={8}
                  className="w-full rounded-xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] px-4 py-3 font-mono text-sm font-black tracking-[0.25em] text-[#151B26] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-[#151B26] mb-1.5">اسمك</label>
                <input
                  type="text"
                  value={joinName}
                  onChange={(e) => setJoinName(e.target.value)}
                  placeholder="اكتب اسمك هنا..."
                  className="w-full rounded-xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] px-4 py-3 text-sm font-black text-[#151B26] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-[#151B26] mb-2">اختر فريقك</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { t: 1 as const, label: 'الفريق الأول', color: team1Color },
                    { t: 2 as const, label: 'الفريق الثاني', color: team2Color },
                    { t: 0 as const, label: 'متفرج', color: '#475569' },
                  ].map((opt) => (
                    <button
                      key={opt.t}
                      type="button"
                      onClick={() => {
                        playTone('click');
                        setJoinTeam(opt.t);
                      }}
                      className={`rounded-xl border-[1.5px] border-[#151B26] py-3 px-2 text-xs font-black transition ${
                        joinTeam === opt.t
                          ? 'text-white shadow-[3px_3px_0px_#151B26]'
                          : 'bg-[#F7F4ED] text-[#151B26] hover:bg-white'
                      }`}
                      style={joinTeam === opt.t ? { backgroundColor: opt.color } : undefined}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-6">
              <button
                type="submit"
                className="btn-mint w-full inline-flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-black"
              >
                <span>دخول غرفة خلية الحروف</span>
                <ArrowLeft className="h-4 w-4" />
              </button>
              <p className="mt-2 text-center text-[11px] font-bold text-slate-500">
                مجاني للضيوف وبدون تسجيل · جرس سرعة مباشر على شاشتك!
              </p>
            </div>
          </form>
        </div>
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
              <li>• 🌐 في وضع الأونلاين (ملتي بلاير): كل لاعب يدخل برابط الدعوة على جواله ويرى اللوحة والسؤال مع جرس سرعة حي بالمسافة أو اللمس!</li>
              <li>• ⭐ الخليتان الذهبيتان تمنحان الفائز بهما أولوية اختيار الحرف القادم مباشرة.</li>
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
