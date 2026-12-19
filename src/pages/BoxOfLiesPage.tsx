import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Globe,
  KeyRound,
  Smartphone,
  Sparkles,
  Trophy,
  Plus,
  Send,
  CheckCircle2,
  Lightbulb,
  RotateCcw,
  Trash2,
  ArrowRight,
  Flame,
  X,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { RoomInviteBanner } from '../components/RoomInviteBanner';
import { BOX_OF_LIES_QUESTIONS, type LiePrompt } from '../data/newGamesData';
import { useApp } from '../context/AppContext';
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

type LiesPhase = 'landing' | 'lobby' | 'writing' | 'voting' | 'reveal' | 'gameover';

interface LiesPlayer {
  id: string;
  clientId?: string;
  name: string;
  score: number;
  isOnline: boolean;
}

interface LieOption {
  id: string;
  text: string;
  isTruth: boolean;
  authorIds: string[];
  authorNames: string[];
  voterIds: string[];
}

interface LiesPublicState {
  roomCode: string;
  hostClientId: string;
  phase: LiesPhase;
  roundNumber: number;
  totalRounds: number;
  players: LiesPlayer[];
  currentPrompt: Pick<LiePrompt, 'id' | 'category' | 'prompt' | 'suggestedLies'> | null;
  truthExplanation: string;
  submittedPlayerIds: string[];
  votedPlayerIds: string[];
  options: LieOption[];
}

function normTxt(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\u064B-\u065F.,!؟?"«»()]/g, '');
}

export const BoxOfLiesPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, playTone, showToast } = useApp();

  const [tabClientId] = useState(() => getTabClientId('lies'));
  const [playMode, setPlayMode] = useState<'local' | 'online'>('local');
  const [networkRole, setNetworkRole] = useState<'host' | 'guest'>('host');
  const [roomCode, setRoomCode] = useState(() => generateRoomCode());
  const [activeBroker, setActiveBroker] = useState<BrokerId>('e');
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');

  // Modals & join form
  const [joinModalOpen, setJoinModalOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joinBroker, setJoinBroker] = useState<BrokerId>('e');
  const [joinName, setJoinName] = useState(() => user?.name || '');
  const [guestSynced, setGuestSynced] = useState(false);

  // Authoritative state on Host / Local
  const [phase, setPhase] = useState<LiesPhase>('landing');
  const [players, setPlayers] = useState<LiesPlayer[]>([]);
  const [hostNameInput, setHostNameInput] = useState(() => user?.name || 'المضيف');
  const [newLocalPlayerName, setNewLocalPlayerName] = useState('');
  const [totalRounds, setTotalRounds] = useState<number>(5);
  const [roundNumber, setRoundNumber] = useState<number>(1);
  const [usedQuestionIds, setUsedQuestionIds] = useState<string[]>([]);
  const [currentQuestion, setCurrentQuestion] = useState<LiePrompt | null>(null);

  // Writing & Voting maps: playerId -> text / optionId
  const [liesMap, setLiesMap] = useState<Record<string, string>>({});
  const [votesMap, setVotesMap] = useState<Record<string, string>>({});
  const [options, setOptions] = useState<LieOption[]>([]);

  // Local device step-by-step inputs & online inputs
  const [localInputIdx, setLocalInputIdx] = useState(0);
  const [myLieText, setMyLieText] = useState('');
  const [mySubmittedLieNorm, setMySubmittedLieNorm] = useState('');
  const [guestPublicState, setGuestPublicState] = useState<LiesPublicState | null>(null);

  const channelRef = useRef<RoomChannel | null>(null);
  const hostStateRef = useRef<any>({});
  const lastGuestStateRef = useRef<LiesPublicState | null>(null);
  const latestActionsRef = useRef<any>({});

  const isHost = playMode === 'local' || networkRole === 'host';
  const inviteUrl = buildInviteUrl('/games/lies/play', roomCode, activeBroker);

  // Hydrate from URL (`?room=`) or local session on mount
  useEffect(() => {
    const { room, broker } = getRoomParamsFromLocation(searchParams);
    if (!room) {
      const savedLocal = loadTabState<any>('lies_local_v1');
      if (savedLocal && savedLocal.phase && savedLocal.phase !== 'landing') {
        setPlayMode('local');
        setNetworkRole('host');
        setPhase(savedLocal.phase);
        setPlayers(savedLocal.players || []);
        setTotalRounds(savedLocal.totalRounds || 5);
        setRoundNumber(savedLocal.roundNumber || 1);
        setUsedQuestionIds(savedLocal.usedQuestionIds || []);
        setCurrentQuestion(savedLocal.currentQuestion || null);
        setLiesMap(savedLocal.liesMap || {});
        setVotesMap(savedLocal.votesMap || {});
        setOptions(savedLocal.options || []);
        setLocalInputIdx(savedLocal.localInputIdx || 0);
      }
      return;
    }

    const savedHost = loadRoomSession<any>('lies', room, 'host');
    if (savedHost && savedHost.hostClientId === tabClientId) {
      setPlayMode('online');
      setNetworkRole('host');
      setRoomCode(room);
      setActiveBroker(savedHost.broker || broker);
      setPhase(savedHost.phase || 'lobby');
      setPlayers(savedHost.players || []);
      setTotalRounds(savedHost.totalRounds || 5);
      setRoundNumber(savedHost.roundNumber || 1);
      setUsedQuestionIds(savedHost.usedQuestionIds || []);
      setCurrentQuestion(savedHost.currentQuestion || null);
      setLiesMap(savedHost.liesMap || {});
      setVotesMap(savedHost.votesMap || {});
      setOptions(savedHost.options || []);
      return;
    }

    const savedGuest = loadRoomSession<{ name: string; broker?: BrokerId }>('lies', room, 'guest');
    if (savedGuest) {
      const savedGuestView = loadRoomSession<LiesPublicState>('lies', room, 'guest_view' as any);
      setPlayMode('online');
      setNetworkRole('guest');
      setRoomCode(room);
      setActiveBroker(savedGuest.broker || broker);
      setJoinCode(room);
      setJoinName(savedGuest.name);
      setPhase('lobby');
      if (savedGuestView) {
        lastGuestStateRef.current = savedGuestView;
        setGuestPublicState(savedGuestView);
        setGuestSynced(true);
      }
      return;
    }

    setRoomCode(room);
    setActiveBroker(broker);
    setJoinCode(room);
    setJoinBroker(broker);
    setJoinModalOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Build & broadcast public state on Host
  const buildPublicState = useCallback((): LiesPublicState => {
    return {
      roomCode,
      hostClientId: tabClientId,
      phase,
      roundNumber,
      totalRounds,
      players,
      currentPrompt: currentQuestion
        ? {
            id: currentQuestion.id,
            category: currentQuestion.category,
            prompt: currentQuestion.prompt,
            suggestedLies: currentQuestion.suggestedLies,
          }
        : null,
      truthExplanation: phase === 'reveal' && currentQuestion ? currentQuestion.explanation : '',
      submittedPlayerIds: Object.keys(liesMap),
      votedPlayerIds: Object.keys(votesMap),
      options:
        phase === 'reveal'
          ? options
          : options.map((o) => ({
              ...o,
              isTruth: false,
              voterIds: [],
              authorIds: [],
              authorNames: [],
            })),
    };
  }, [roomCode, tabClientId, phase, roundNumber, totalRounds, players, currentQuestion, liesMap, votesMap, options]);

  const broadcastState = useCallback(() => {
    if (playMode !== 'online' || networkRole !== 'host') return;
    const pub = buildPublicState();
    channelRef.current?.send('LIES_STATE', pub, 'host');
    saveRoomSession('lies', roomCode, 'host', {
      hostClientId: tabClientId,
      broker: activeBroker,
      phase,
      players,
      totalRounds,
      roundNumber,
      usedQuestionIds,
      currentQuestion,
      liesMap,
      votesMap,
      options,
    });
  }, [
    playMode,
    networkRole,
    buildPublicState,
    roomCode,
    tabClientId,
    activeBroker,
    phase,
    players,
    totalRounds,
    roundNumber,
    usedQuestionIds,
    currentQuestion,
    liesMap,
    votesMap,
    options,
  ]);

  useEffect(() => {
    if (playMode === 'online' && networkRole === 'host' && phase !== 'landing') {
      broadcastState();
    }
  }, [playMode, networkRole, phase, broadcastState]);

  useEffect(() => {
    if (playMode === 'local' && phase !== 'landing') {
      saveTabState('lies_local_v1', {
        phase,
        players,
        totalRounds,
        roundNumber,
        usedQuestionIds,
        currentQuestion,
        liesMap,
        votesMap,
        options,
        localInputIdx,
      });
    }
  }, [
    playMode,
    phase,
    players,
    totalRounds,
    roundNumber,
    usedQuestionIds,
    currentQuestion,
    liesMap,
    votesMap,
    options,
    localInputIdx,
  ]);

  // Finalize lies -> build voting choices
  const buildVotingOptions = useCallback(
    (q: LiePrompt, currentLies: Record<string, string>, curPlayers: LiesPlayer[]): LieOption[] => {
      const truthNorm = normTxt(q.answer);
      const mapByNorm = new Map<string, LieOption>();

      mapByNorm.set(truthNorm, {
        id: 'truth',
        text: q.answer,
        isTruth: true,
        authorIds: [],
        authorNames: [],
        voterIds: [],
      });

      curPlayers.forEach((p) => {
        const raw = (currentLies[p.id] || '').trim();
        if (!raw) return;
        const n = normTxt(raw);
        if (n === truthNorm) return;
        const existing = mapByNorm.get(n);
        if (existing) {
          existing.authorIds.push(p.id);
          existing.authorNames.push(p.name);
        } else {
          mapByNorm.set(n, {
            id: `lie-${p.id}`,
            text: raw,
            isTruth: false,
            authorIds: [p.id],
            authorNames: [p.name],
            voterIds: [],
          });
        }
      });

      // Ensure at least 3 choices using decoys if players were few
      for (let i = 0; i < q.suggestedLies.length && mapByNorm.size < 4; i++) {
        const decoy = q.suggestedLies[i];
        const dn = normTxt(decoy);
        if (!mapByNorm.has(dn)) {
          mapByNorm.set(dn, {
            id: `decoy-${i}`,
            text: decoy,
            isTruth: false,
            authorIds: [],
            authorNames: ['الصندوق الخادع 🎲'],
            voterIds: [],
          });
        }
      }

      return Array.from(mapByNorm.values()).sort(() => Math.random() - 0.5);
    },
    []
  );

  // Finalize votes -> score & transition to reveal
  const finalizeVotesAndReveal = useCallback(
    (currentVotes: Record<string, string>, curOptions: LieOption[], curPlayers: LiesPlayer[]) => {
      const updatedOptions = curOptions.map((opt) => ({
        ...opt,
        voterIds: Object.entries(currentVotes)
          .filter(([, chosenId]) => chosenId === opt.id)
          .map(([pid]) => pid),
      }));

      const scoredPlayers = curPlayers.map((p) => {
        let delta = 0;
        const votedOpt = updatedOptions.find((o) => o.id === currentVotes[p.id]);
        if (votedOpt?.isTruth) {
          delta += 1000;
        }
        updatedOptions.forEach((opt) => {
          if (!opt.isTruth && opt.authorIds.includes(p.id)) {
            const fooledCount = opt.voterIds.filter((vid) => vid !== p.id).length;
            delta += fooledCount * 500;
          }
        });
        return { ...p, score: p.score + delta };
      });

      setOptions(updatedOptions);
      setPlayers(scoredPlayers);
      setPhase('reveal');
      playTone('win');
    },
    [playTone]
  );

  hostStateRef.current = {
    phase,
    players,
    currentQuestion,
    liesMap,
    votesMap,
    options,
  };

  latestActionsRef.current.broadcastNow = broadcastState;
  latestActionsRef.current.handleHostMessage = (env: { type: string; payload: any; senderId: string }) => {
    const st = hostStateRef.current;
    if (env.type === 'LIES_JOIN') {
      const { name } = env.payload as { name: string };
      const cleanName = (name || 'لاعب').trim().slice(0, 22);
      const cur: LiesPlayer[] = st.players || [];
      const existingIdx = cur.findIndex((p) => p.clientId === env.senderId);
      if (existingIdx >= 0) {
        const updated = [...cur];
        updated[existingIdx] = { ...updated[existingIdx], name: cleanName, isOnline: true };
        setPlayers(updated);
      } else if (cur.length < 10) {
        const joined: LiesPlayer = {
          id: `lp-${env.senderId}`,
          clientId: env.senderId,
          name: cleanName,
          score: 0,
          isOnline: true,
        };
        setPlayers([...cur, joined]);
        playTone('correct');
        showToast(`🟢 انضم «${cleanName}» لصندوق الأكاذيب!`, 'success');
      }
      return;
    }

    if (env.type === 'LIES_SYNC_REQ') {
      broadcastState();
      return;
    }

    if (env.type === 'LIES_SUBMIT_LIE' && st.phase === 'writing' && st.currentQuestion) {
      const { text } = env.payload as { text: string };
      const senderPlayer = (st.players as LiesPlayer[]).find((p) => p.clientId === env.senderId);
      if (!senderPlayer || !text?.trim()) return;
      const nextLies = { ...st.liesMap, [senderPlayer.id]: text.trim() };
      setLiesMap(nextLies);
      playTone('click');
      const onlineIds = (st.players as LiesPlayer[]).filter((p) => p.isOnline).map((p) => p.id);
      if (onlineIds.length > 0 && onlineIds.every((id) => Boolean(nextLies[id]))) {
        const built = buildVotingOptions(st.currentQuestion, nextLies, st.players);
        setOptions(built);
        setVotesMap({});
        setPhase('voting');
        playTone('buzzer');
      }
      return;
    }

    if (env.type === 'LIES_SUBMIT_VOTE' && st.phase === 'voting') {
      const { optionId } = env.payload as { optionId: string };
      const senderPlayer = (st.players as LiesPlayer[]).find((p) => p.clientId === env.senderId);
      if (!senderPlayer || !optionId) return;
      const opt = (st.options as LieOption[]).find((o) => o.id === optionId);
      if (opt && opt.authorIds.includes(senderPlayer.id)) return;
      const nextVotes = { ...st.votesMap, [senderPlayer.id]: optionId };
      setVotesMap(nextVotes);
      playTone('click');
      const onlineIds = (st.players as LiesPlayer[]).filter((p) => p.isOnline).map((p) => p.id);
      if (onlineIds.length > 0 && onlineIds.every((id) => Boolean(nextVotes[id]))) {
        finalizeVotesAndReveal(nextVotes, st.options, st.players);
      }
    }
  };

  // Connect room channel when online
  const isOnlineActive = playMode === 'online' && phase !== 'landing' && Boolean(roomCode);
  useEffect(() => {
    if (!isOnlineActive) return;
    channelRef.current?.close();
    const ch = connectRoomChannel({
      game: 'lies',
      roomCode,
      role: networkRole,
      clientId: tabClientId,
      preferredBroker: activeBroker,
      onStatus: (st, br) => {
        setConnectionStatus(st);
        setActiveBroker(br);
        if (st === 'connected' && networkRole === 'guest') {
          const saved = loadRoomSession<{ name: string }>('lies', roomCode, 'guest');
          if (saved) {
            ch.send('LIES_JOIN', { name: saved.name }, 'guest');
          } else {
            ch.send('LIES_SYNC_REQ', {}, 'guest');
          }
        }
        if (st === 'connected' && networkRole === 'host') {
          latestActionsRef.current.broadcastNow?.();
        }
      },
      onMessage: (env) => {
        if (networkRole === 'host') {
          latestActionsRef.current.handleHostMessage?.(env);
        } else if (env.type === 'LIES_STATE') {
          const incoming = env.payload as LiesPublicState;
          const prev = lastGuestStateRef.current;
          lastGuestStateRef.current = incoming;
          setGuestPublicState(incoming);
          setGuestSynced(true);
          if (prev?.phase !== incoming.phase) {
            setMyLieText('');
            if (incoming.phase === 'writing') setMySubmittedLieNorm('');
            if (incoming.phase === 'reveal') playTone('win');
            else if (incoming.phase === 'voting') playTone('buzzer');
          }
        } else if (env.type === 'LIES_KICKED') {
          const { targetClientId } = env.payload as { targetClientId: string };
          if (targetClientId === tabClientId) {
            clearRoomSession('lies', roomCode);
            clearRoomSession('lies', roomCode, 'guest_view' as any);
            setGuestPublicState(null);
            setPlayMode('local');
            setSearchParams({});
            setPhase('landing');
            showToast('تمت مغادرتك من الغرفة.', 'warning');
          }
        }
      },
    });
    channelRef.current = ch;
    return () => {
      ch.close();
      if (channelRef.current === ch) channelRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnlineActive, networkRole, roomCode]);

  // Auto-retry sync if Guest not synced yet
  useEffect(() => {
    if (!isOnlineActive || networkRole !== 'guest' || guestSynced || connectionStatus !== 'connected') {
      return;
    }
    const iv = setInterval(() => {
      const saved = loadRoomSession<{ name: string }>('lies', roomCode, 'guest');
      if (saved) channelRef.current?.send('LIES_JOIN', { name: saved.name }, 'guest');
      else channelRef.current?.send('LIES_SYNC_REQ', {}, 'guest');
    }, 2500);
    return () => clearInterval(iv);
  }, [isOnlineActive, networkRole, guestSynced, connectionStatus, roomCode]);

  useEffect(() => {
    if (!isOnlineActive || networkRole !== 'guest' || !guestPublicState) return;
    saveRoomSession('lies', roomCode, 'guest_view' as any, guestPublicState);
  }, [isOnlineActive, networkRole, roomCode, guestPublicState]);

  // ==================== ACTIONS ====================

  const handleHostCreateOnline = () => {
    playTone('click');
    clearTabState('lies_local_v1');
    const code = generateRoomCode();
    const hostName = (hostNameInput || user?.name || 'المضيف').trim();
    const initPlayers: LiesPlayer[] = [
      { id: `host-${tabClientId}`, clientId: tabClientId, name: hostName, score: 0, isOnline: true },
    ];
    saveRoomSession('lies', code, 'host', {
      hostClientId: tabClientId,
      broker: 'e',
      phase: 'lobby',
      players: initPlayers,
      totalRounds: 5,
      roundNumber: 1,
      usedQuestionIds: [],
    });
    setPlayMode('online');
    setNetworkRole('host');
    setRoomCode(code);
    setActiveBroker('e');
    setPlayers(initPlayers);
    setPhase('lobby');
    setSearchParams({ room: code });
  };

  const handleHostCreateLocal = () => {
    playTone('click');
    setPlayMode('local');
    setNetworkRole('host');
    setPlayers([]);
    setSearchParams({});
    setPhase('lobby');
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
    clearTabState('lies_local_v1');
    saveRoomSession('lies', cleanCode, 'guest', { name: cleanName, broker: joinBroker });
    setPlayMode('online');
    setNetworkRole('guest');
    setRoomCode(cleanCode);
    setActiveBroker(joinBroker);
    setGuestPublicState(null);
    setGuestSynced(false);
    setJoinModalOpen(false);
    setPhase('lobby');
    setSearchParams(joinBroker !== 'e' ? { room: cleanCode, b: joinBroker } : { room: cleanCode });
  };

  const handleLeaveRoom = () => {
    playTone('click');
    channelRef.current?.close();
    clearRoomSession('lies', roomCode);
    clearRoomSession('lies', roomCode, 'guest_view' as any);
    clearTabState('lies_local_v1');
    setGuestPublicState(null);
    setPlayMode('local');
    setNetworkRole('host');
    setSearchParams({});
    setPhase('landing');
  };

  const addLocalSeat = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newLocalPlayerName.trim();
    if (!clean || players.length >= 10) return;
    playTone('correct');
    setPlayers((prev) => [
      ...prev,
      { id: `loc-${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, name: clean, score: 0, isOnline: false },
    ]);
    setNewLocalPlayerName('');
  };

  const removePlayer = (p: LiesPlayer) => {
    playTone('click');
    setPlayers((prev) => prev.filter((x) => x.id !== p.id));
    if (playMode === 'online' && p.isOnline && p.clientId) {
      channelRef.current?.send('LIES_KICKED', { targetClientId: p.clientId }, 'host');
    }
  };

  const pickFreshQuestion = (alreadyUsed: string[]): LiePrompt => {
    const unused = BOX_OF_LIES_QUESTIONS.filter((q) => !alreadyUsed.includes(q.id));
    const pool = unused.length > 0 ? unused : BOX_OF_LIES_QUESTIONS;
    return pool[Math.floor(Math.random() * pool.length)];
  };

  const startRound = (nextRoundNum: number, prevUsedIds: string[]) => {
    if (players.length < 2) {
      showToast('أضف لاعبين اثنين على الأقل لبدء صندوق الأكاذيب!', 'warning');
      return;
    }
    const q = pickFreshQuestion(prevUsedIds);
    playTone('correct');
    setRoundNumber(nextRoundNum);
    setUsedQuestionIds([...prevUsedIds, q.id]);
    setCurrentQuestion(q);
    setLiesMap({});
    setVotesMap({});
    setOptions([]);
    setLocalInputIdx(0);
    setMyLieText('');
    setPhase('writing');
  };

  const submitMyOnlineLie = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = myLieText.trim();
    if (!clean || !viewPrompt) return;
    if (currentQuestion && normTxt(clean) === normTxt(currentQuestion.answer)) {
      showToast('واو! هذه هي الإجابة الحقيقية بالضبط — اكتب كذبة خادعة بدلاً منها 😉', 'warning');
      playTone('wrong');
      return;
    }
    playTone('correct');
    setMySubmittedLieNorm(normTxt(clean));
    if (networkRole === 'host') {
      const hostP = players.find((p) => p.clientId === tabClientId);
      if (!hostP) return;
      const nextLies = { ...liesMap, [hostP.id]: clean };
      setLiesMap(nextLies);
      const onlineIds = players.filter((p) => p.isOnline).map((p) => p.id);
      if (onlineIds.length > 0 && onlineIds.every((id) => Boolean(nextLies[id])) && currentQuestion) {
        setOptions(buildVotingOptions(currentQuestion, nextLies, players));
        setVotesMap({});
        setPhase('voting');
        playTone('buzzer');
      }
    } else {
      channelRef.current?.send('LIES_SUBMIT_LIE', { text: clean }, 'guest');
    }
    setMyLieText('');
  };

  const submitLocalStepLie = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = myLieText.trim();
    const activeP = players[localInputIdx];
    if (!clean || !activeP || !currentQuestion) return;
    if (normTxt(clean) === normTxt(currentQuestion.answer)) {
      showToast('هذه مطابقة للحقيقة! اختر كذبة مختلفة.', 'warning');
      return;
    }
    const nextLies = { ...liesMap, [activeP.id]: clean };
    setLiesMap(nextLies);
    setMyLieText('');
    playTone('correct');
    if (localInputIdx + 1 < players.length) {
      setLocalInputIdx(localInputIdx + 1);
    } else {
      setOptions(buildVotingOptions(currentQuestion, nextLies, players));
      setVotesMap({});
      setLocalInputIdx(0);
      setPhase('voting');
      playTone('buzzer');
    }
  };

  const submitVote = (optionId: string) => {
    if (playMode === 'local') {
      const activeP = players[localInputIdx];
      if (!activeP) return;
      const opt = options.find((o) => o.id === optionId);
      if (opt?.authorIds.includes(activeP.id)) {
        showToast('لا يمكنك التصويت لكذبتك! اختر إجابة أخرى.', 'warning');
        return;
      }
      const nextVotes = { ...votesMap, [activeP.id]: optionId };
      setVotesMap(nextVotes);
      playTone('click');
      if (localInputIdx + 1 < players.length) {
        setLocalInputIdx(localInputIdx + 1);
      } else {
        finalizeVotesAndReveal(nextVotes, options, players);
      }
      return;
    }

    if (networkRole === 'host') {
      const hostP = players.find((p) => p.clientId === tabClientId);
      if (!hostP) return;
      const opt = options.find((o) => o.id === optionId);
      if (opt?.authorIds.includes(hostP.id)) {
        showToast('هذه كذبتك! حاول اكتشاف الحقيقة من بقية الخيارات.', 'warning');
        return;
      }
      const nextVotes = { ...votesMap, [hostP.id]: optionId };
      setVotesMap(nextVotes);
      playTone('click');
      const onlineIds = players.filter((p) => p.isOnline).map((p) => p.id);
      if (onlineIds.length > 0 && onlineIds.every((id) => Boolean(nextVotes[id]))) {
        finalizeVotesAndReveal(nextVotes, options, players);
      }
    } else {
      channelRef.current?.send('LIES_SUBMIT_VOTE', { optionId }, 'guest');
      playTone('click');
    }
  };

  // Resolved view values (Host vs Guest)
  const viewPhase: LiesPhase =
    playMode === 'online' && networkRole === 'guest' && guestPublicState ? guestPublicState.phase : phase;
  const viewPlayers: LiesPlayer[] =
    playMode === 'online' && networkRole === 'guest' && guestPublicState ? guestPublicState.players : players;
  const viewRound: number =
    playMode === 'online' && networkRole === 'guest' && guestPublicState ? guestPublicState.roundNumber : roundNumber;
  const viewTotalRounds: number =
    playMode === 'online' && networkRole === 'guest' && guestPublicState ? guestPublicState.totalRounds : totalRounds;
  const viewPrompt =
    playMode === 'online' && networkRole === 'guest' && guestPublicState
      ? guestPublicState.currentPrompt
      : currentQuestion;
  const viewSubmittedIds =
    playMode === 'online' && networkRole === 'guest' && guestPublicState
      ? guestPublicState.submittedPlayerIds
      : Object.keys(liesMap);
  const viewVotedIds =
    playMode === 'online' && networkRole === 'guest' && guestPublicState
      ? guestPublicState.votedPlayerIds
      : Object.keys(votesMap);
  const viewOptions =
    playMode === 'online' && networkRole === 'guest' && guestPublicState ? guestPublicState.options : options;
  const viewExplanation =
    playMode === 'online' && networkRole === 'guest' && guestPublicState
      ? guestPublicState.truthExplanation
      : currentQuestion?.explanation || '';

  const myPlayer = viewPlayers.find((p) => p.clientId === tabClientId) || null;
  const iSubmittedLie = myPlayer ? viewSubmittedIds.includes(myPlayer.id) : false;
  const iVoted = myPlayer ? viewVotedIds.includes(myPlayer.id) : false;

  const suggestLieForMe = () => {
    const suggestions = viewPrompt?.suggestedLies || [];
    if (suggestions.length === 0) return;
    playTone('click');
    setMyLieText(suggestions[Math.floor(Math.random() * suggestions.length)]);
  };

  const sortedByScore = [...viewPlayers].sort((a, b) => b.score - a.score);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar variant="game" />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 py-8">
        {playMode === 'online' && viewPhase !== 'landing' && (
          <RoomInviteBanner
            roomCode={roomCode}
            inviteUrl={inviteUrl}
            gameTitle="صندوق الأكاذيب"
            status={connectionStatus}
            role={networkRole}
            onlineCount={Math.max(1, viewPlayers.filter((p) => p.isOnline).length)}
            compact={viewPhase !== 'lobby'}
            onSyncRequest={() => channelRef.current?.send('LIES_SYNC_REQ', {}, 'guest')}
            onCopySuccess={(msg) => showToast(msg, 'success')}
          />
        )}

        {/* Guest connecting banner */}
        {playMode === 'online' && networkRole === 'guest' && !guestSynced && (
          <div className="mb-6 rounded-3xl poster-card p-8 text-center animate-pop-in">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-[#151B26] bg-[#FEF3DC] text-[#B45309]">
              <Globe className="h-7 w-7 animate-spin" />
            </div>
            <h2 className="mt-4 font-display text-2xl font-black text-[#151B26]">
              جاري الاتصال بغرفة صندوق الأكاذيب ({roomCode})...
            </h2>
            <p className="mt-1.5 text-xs font-bold text-slate-600">
              يتم الآن ربط جوالك بطاولة اللاعبين ومزامنة الأسئلة.
            </p>
            <button type="button" onClick={handleLeaveRoom} className="btn-ghost-arena mt-4 rounded-xl px-5 py-2 text-xs font-black">
              مغادرة الغرفة
            </button>
          </div>
        )}

        {/* LANDING */}
        {viewPhase === 'landing' && (
          <div className="space-y-8 animate-pop-in">
            <div className="text-center max-w-2xl mx-auto">
              <span className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#151B26] bg-[#FEF3DC] px-3.5 py-1 text-xs font-black text-[#9A5609]">
                <Flame className="h-3.5 w-3.5 text-[#D6452D]" />
                جديد من ابتكار «من أول» · بدون هوست منفصل!
              </span>
              <h1 className="mt-3 font-display text-4xl sm:text-5xl font-black text-[#151B26]">
                صندوق الأكاذيب 🎭
              </h1>
              <p className="mt-2.5 text-sm sm:text-base font-medium text-slate-600">
                تظهر للجميع حقيقة مدهشة ينقصها فراغ — اكتب كذبة مقنعة تخدع بها أصدقاءك، واصدق الحقيقة قبلهم! الكل يلعب من جواله ولا تحتاجون مذيعاً منفصلاً.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="rounded-3xl poster-card p-6 border-2 border-[#151B26] shadow-[6px_6px_0px_#B45309] flex flex-col justify-between">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[#E6F7F2] border border-[#0D7C66] px-2.5 py-0.5 text-[11px] font-black text-[#0A6656]">
                    ملتي بلاير · ٢ إلى ١٠ لاعبين 🌐
                  </span>
                  <h2 className="mt-3 font-display text-2xl font-black text-[#151B26]">أنشئ غرفة أونلاين</h2>
                  <p className="mt-1.5 text-xs font-semibold text-slate-600 leading-relaxed">
                    افتح غرفة مباشرة برمز دعوة ورابط؛ يدخل أصدقاؤك من جوالاتهم وتلعب معهم في نفس الوقت!
                  </p>
                  <div className="mt-3">
                    <label className="text-[11px] font-black text-slate-500">اسمك داخل الغرفة</label>
                    <input
                      type="text"
                      value={hostNameInput}
                      onChange={(e) => setHostNameInput(e.target.value)}
                      placeholder="اكتب اسمك..."
                      className="mt-1 w-full rounded-xl border-2 border-[#151B26] bg-[#FAF6EE] px-3 py-2 text-xs font-bold"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleHostCreateOnline}
                  className="btn-mint mt-5 w-full rounded-xl py-3 text-sm font-black inline-flex items-center justify-center gap-2"
                >
                  <Globe className="h-4 w-4" />
                  إنشاء غرفة أونلاين بالرابط 🌐
                </button>
              </div>

              <div className="rounded-3xl poster-card p-6 border-2 border-[#151B26] shadow-[6px_6px_0px_#5B21B6] flex flex-col justify-between">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[#EDE8F5] border border-[#5B21B6] px-2.5 py-0.5 text-[11px] font-black text-[#5B21B6]">
                    دخول سريع بالرمز 🔑
                  </span>
                  <h2 className="mt-3 font-display text-2xl font-black text-[#151B26]">انضم برمز الغرفة</h2>
                  <p className="mt-1.5 text-xs font-semibold text-slate-600 leading-relaxed">
                    عندك رمز مكون من ٦ حروف أو رابط من صديقك؟ اكتبه وادخل التحدي فوراً من متصفحك مجاناً.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setJoinModalOpen(true)}
                  className="btn-lavender mt-5 w-full rounded-xl py-3 text-sm font-black inline-flex items-center justify-center gap-2"
                >
                  <KeyRound className="h-4 w-4" />
                  انضم لغرفة برمز المضيف 🔑
                </button>
              </div>

              <div className="rounded-3xl poster-card p-6 border-2 border-[#151B26] shadow-[6px_6px_0px_#D6452D] flex flex-col justify-between">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[#FBE5D2] border border-[#D6452D] px-2.5 py-0.5 text-[11px] font-black text-[#B93822]">
                    في نفس المجلس 📱
                  </span>
                  <h2 className="mt-3 font-display text-2xl font-black text-[#151B26]">لعب محلي (جهاز واحد)</h2>
                  <p className="mt-1.5 text-xs font-semibold text-slate-600 leading-relaxed">
                    أضف أسماء الموجودين معك ومرّر الجوال بالدور ليكتب كل واحد كذبته السرية ثم تصوتون.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleHostCreateLocal}
                  className="btn-coral mt-5 w-full rounded-xl py-3 text-sm font-black inline-flex items-center justify-center gap-2"
                >
                  <Smartphone className="h-4 w-4" />
                  ابدأ جولة على نفس الجهاز 📱
                </button>
              </div>
            </div>
          </div>
        )}

        {/* LOBBY */}
        {viewPhase === 'lobby' && (
          <div className="space-y-6 animate-pop-in">
            <div className="rounded-3xl poster-card p-6 sm:p-8 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#151B26]/10 pb-4">
                <div>
                  <h1 className="font-display text-2xl sm:text-3xl font-black text-[#151B26]">
                    صالة صندوق الأكاذيب ({viewPlayers.length} / ١٠ لاعبين)
                  </h1>
                  <p className="text-xs font-bold text-slate-500 mt-1">
                    كل لاعب يحصل على +١٠٠٠ نقطة لاكتشاف الحقيقة، و+٥٠٠ نقطة لكل شخص يخدعه بكذبته!
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={handleLeaveRoom} className="btn-ghost-arena rounded-xl px-4 py-2 text-xs font-black text-rose-700">
                    خروج
                  </button>
                  {isHost && (
                    <button
                      type="button"
                      onClick={() => startRound(1, [])}
                      className="btn-mint rounded-xl px-5 py-2.5 text-xs sm:text-sm font-black inline-flex items-center gap-2"
                    >
                      <Sparkles className="h-4 w-4" />
                      ابدأ الجولة الأولى
                    </button>
                  )}
                </div>
              </div>

              {isHost && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <form onSubmit={addLocalSeat} className="rounded-2xl border-2 border-[#151B26] bg-[#FAF6EE] p-4 space-y-3">
                    <div className="text-xs font-black text-[#151B26]">إضافة لاعب بجانبك (أو محلي)</div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newLocalPlayerName}
                        onChange={(e) => setNewLocalPlayerName(e.target.value)}
                        placeholder="اسم اللاعب..."
                        className="flex-1 rounded-xl border-2 border-[#151B26] bg-white px-3 py-2 text-xs font-bold"
                      />
                      <button type="submit" className="btn-ink rounded-xl px-4 py-2 text-xs font-black inline-flex items-center gap-1">
                        <Plus className="h-3.5 w-3.5" />
                        إضافة
                      </button>
                    </div>
                  </form>

                  <div className="rounded-2xl border-2 border-[#151B26] bg-[#FAF6EE] p-4 space-y-2.5">
                    <div className="text-xs font-black text-[#151B26]">عدد الجولات في السهرة</div>
                    <div className="flex gap-2">
                      {[3, 5, 7, 10].map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => {
                            playTone('click');
                            setTotalRounds(r);
                          }}
                          className={`flex-1 rounded-xl border-2 border-[#151B26] py-2 text-xs font-black transition ${
                            totalRounds === r ? 'bg-[#5B21B6] text-white' : 'bg-white text-[#151B26]'
                          }`}
                        >
                          {r} جولات
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                {viewPlayers.map((p) => (
                  <div
                    key={p.id}
                    className={`rounded-2xl border-2 border-[#151B26] p-3 text-center relative ${
                      p.clientId === tabClientId ? 'bg-[#E6F7F2]' : 'bg-white'
                    }`}
                  >
                    {isHost && p.clientId !== tabClientId && (
                      <button
                        type="button"
                        onClick={() => removePlayer(p)}
                        className="absolute top-2 left-2 text-rose-600 hover:text-rose-800"
                        title="إزالة"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <div className="text-lg">{p.isOnline ? '🌐' : '📱'}</div>
                    <div className="mt-1 font-display text-sm font-black text-[#151B26] truncate">
                      {p.name}
                    </div>
                    {p.clientId === tabClientId && (
                      <span className="text-[10px] font-black text-[#0D7C66]">(أنت)</span>
                    )}
                  </div>
                ))}
                {viewPlayers.length === 0 && (
                  <div className="col-span-full text-center py-6 text-xs font-bold text-slate-500">
                    أضف لاعبين اثنين على الأقل للبدء أو شارك الرمز أعلاه!
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* WRITING PHASE */}
        {viewPhase === 'writing' && viewPrompt && (
          <div className="space-y-6 animate-pop-in">
            <div className="flex items-center justify-between text-xs font-black text-slate-600">
              <span className="rounded-lg bg-[#FEF3DC] border border-[#151B26] px-3 py-1 text-[#9A5609]">
                الجولة {viewRound} من {viewTotalRounds} · {viewPrompt.category}
              </span>
              <span className="rounded-lg bg-white border border-[#151B26] px-3 py-1">
                كتب كذبته: {viewSubmittedIds.length} / {viewPlayers.length}
              </span>
            </div>

            <div className="rounded-3xl border-2 border-[#151B26] bg-[#1B162A] p-6 sm:p-8 text-white shadow-[7px_7px_0px_#B45309]">
              <h2 className="font-display text-xl sm:text-3xl font-black leading-relaxed text-[#F3EFFA]">
                {viewPrompt.prompt}
              </h2>
            </div>

            {playMode === 'local' ? (
              <div className="rounded-3xl poster-card p-6 sm:p-8 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-xl font-black text-[#151B26]">
                    دور اللاعب «{players[localInputIdx]?.name}» لكتابة كذبته السرية:
                  </h3>
                  <button
                    type="button"
                    onClick={suggestLieForMe}
                    className="btn-ghost-arena rounded-xl px-3 py-1.5 text-xs font-black inline-flex items-center gap-1"
                  >
                    <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
                    اقترح كذبة 💡
                  </button>
                </div>
                <form onSubmit={submitLocalStepLie} className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    value={myLieText}
                    onChange={(e) => setMyLieText(e.target.value)}
                    placeholder="اكتب إجابة مزيفة تبدو مقنعة ومضحكة..."
                    className="flex-1 rounded-xl border-2 border-[#151B26] bg-[#FAF6EE] px-4 py-3 text-sm font-bold"
                  />
                  <button type="submit" className="btn-mint rounded-xl px-6 py-3 text-sm font-black inline-flex items-center justify-center gap-2">
                    <Send className="h-4 w-4" />
                    اعتمد كذبتي ومَرّر الجوال
                  </button>
                </form>
              </div>
            ) : (
              <div className="rounded-3xl poster-card p-6 sm:p-8 space-y-4">
                {iSubmittedLie ? (
                  <div className="text-center py-6 space-y-2">
                    <CheckCircle2 className="h-10 w-10 text-[#0D7C66] mx-auto" />
                    <div className="font-display text-xl font-black text-[#151B26]">
                      تم تسجيل كذبتك السرية بنجاح! 🎭
                    </div>
                    <p className="text-xs font-bold text-slate-500">
                      بانتظار بقية الأصدقاء ليكتبوا أكاذيبهم... ({viewSubmittedIds.length} / {viewPlayers.length})
                    </p>
                  </div>
                ) : (
                  <form onSubmit={submitMyOnlineLie} className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="font-display text-lg font-black text-[#151B26]">
                        اكتب كذبتك السرية لإقناع البقية:
                      </label>
                      <button
                        type="button"
                        onClick={suggestLieForMe}
                        className="btn-ghost-arena rounded-xl px-3 py-1.5 text-xs font-black inline-flex items-center gap-1"
                      >
                        <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
                        اقترح كذبة ذكية 💡
                      </button>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-3">
                      <input
                        type="text"
                        value={myLieText}
                        onChange={(e) => setMyLieText(e.target.value)}
                        placeholder="أقنعهم أن جوابك هو الحقيقة..."
                        className="flex-1 rounded-xl border-2 border-[#151B26] bg-[#FAF6EE] px-4 py-3 text-sm font-bold"
                      />
                      <button type="submit" className="btn-mint rounded-xl px-6 py-3 text-sm font-black inline-flex items-center justify-center gap-2">
                        <Send className="h-4 w-4" />
                        إرسال الكذبة
                      </button>
                    </div>
                  </form>
                )}

                {isHost && (
                  <div className="pt-3 border-t border-[#151B26]/10 flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        if (!currentQuestion) return;
                        setOptions(buildVotingOptions(currentQuestion, liesMap, players));
                        setVotesMap({});
                        setPhase('voting');
                        playTone('buzzer');
                      }}
                      className="btn-coral rounded-xl px-4 py-2 text-xs font-black"
                    >
                      عرض الخيارات للجميع الآن ({viewSubmittedIds.length}/{viewPlayers.length})
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* VOTING PHASE */}
        {viewPhase === 'voting' && viewPrompt && (
          <div className="space-y-6 animate-pop-in">
            <div className="flex items-center justify-between text-xs font-black">
              <span className="rounded-lg bg-[#EDE8F5] border border-[#151B26] px-3 py-1 text-[#5B21B6]">
                اختر الإجابة الحقيقية الصحيحة! 🔍
              </span>
              <span className="rounded-lg bg-white border border-[#151B26] px-3 py-1">
                صوّتوا: {viewVotedIds.length} / {viewPlayers.length}
              </span>
            </div>

            <div className="rounded-3xl border-2 border-[#151B26] bg-[#1B162A] p-6 text-white">
              <h2 className="font-display text-xl sm:text-2xl font-black text-[#F3EFFA]">
                {viewPrompt.prompt}
              </h2>
              {playMode === 'local' && (
                <div className="mt-3 inline-flex items-center gap-2 rounded-xl bg-[#F4C95D] px-3.5 py-1.5 text-xs font-black text-[#151B26]">
                  دور «{players[localInputIdx]?.name}» للتصويت على الإجابة الصح
                </div>
              )}
            </div>

            {playMode === 'online' && iVoted ? (
              <div className="rounded-3xl poster-card p-8 text-center space-y-2">
                <CheckCircle2 className="h-10 w-10 text-[#0D7C66] mx-auto" />
                <div className="font-display text-xl font-black text-[#151B26]">تم استلام تصويتك!</div>
                <p className="text-xs font-bold text-slate-500">
                  بانتظار بقية اللاعبين... ({viewVotedIds.length} / {viewPlayers.length})
                </p>
                {isHost && (
                  <button
                    type="button"
                    onClick={() => finalizeVotesAndReveal(votesMap, options, players)}
                    className="btn-coral mt-3 rounded-xl px-5 py-2.5 text-xs font-black"
                  >
                    كشف الحقيقة والنتائج الآن 🔍
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {viewOptions.map((opt, idx) => {
                  const isOwnLie =
                    playMode === 'local'
                      ? Boolean(players[localInputIdx] && opt.authorIds.includes(players[localInputIdx].id))
                      : Boolean(mySubmittedLieNorm && normTxt(opt.text) === mySubmittedLieNorm);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isOwnLie}
                      onClick={() => submitVote(opt.id)}
                      className={`rounded-2xl border-2 border-[#151B26] p-5 text-right shadow-[4px_4px_0px_#151B26] transition flex items-start justify-between gap-3 ${
                        isOwnLie
                          ? 'bg-[#FBE5D2] opacity-85 cursor-not-allowed'
                          : 'bg-white hover:bg-[#E6F7F2] hover:-translate-y-0.5'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-[#151B26] bg-[#C4B5FD] text-xs font-black text-[#151B26]">
                          {idx + 1}
                        </span>
                        <span className="font-display text-base sm:text-lg font-black text-[#151B26]">
                          {opt.text}
                        </span>
                      </div>
                      {isOwnLie && (
                        <span className="shrink-0 rounded-lg border border-[#151B26] bg-white px-2 py-0.5 text-[10px] font-black text-[#B93822]">
                          كذبتك 🎭
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* REVEAL PHASE */}
        {viewPhase === 'reveal' && (
          <div className="space-y-6 animate-pop-in">
            <div className="rounded-3xl border-2 border-[#151B26] bg-[#0D7C66] p-6 text-white shadow-[7px_7px_0px_#151B26]">
              <div className="text-xs font-black text-[#C4EFE0]">كشف الحقيقة · الجولة {viewRound}</div>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-black">
                {viewOptions.find((o) => o.isTruth)?.text}
              </h2>
              {viewExplanation && (
                <p className="mt-2 text-xs sm:text-sm font-semibold text-[#E6F7F2]">{viewExplanation}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {viewOptions.map((opt) => {
                const voters = opt.voterIds
                  .map((vid) => viewPlayers.find((p) => p.id === vid)?.name)
                  .filter(Boolean);
                return (
                  <div
                    key={opt.id}
                    className={`rounded-2xl border-2 border-[#151B26] p-4 space-y-2 ${
                      opt.isTruth ? 'bg-[#C4EFE0]' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-base font-black text-[#151B26]">
                        {opt.isTruth ? '✅ ' : '😈 '}
                        {opt.text}
                      </span>
                      <span className="rounded-lg border border-[#151B26] bg-white px-2 py-0.5 text-[10px] font-black">
                        {opt.isTruth ? 'الحقيقة (+١٠٠٠)' : opt.authorNames.join('، ') || 'الصندوق'}
                      </span>
                    </div>
                    <div className="text-xs font-bold text-slate-600">
                      {voters.length > 0 ? `صدّقها: ${voters.join('، ')}` : 'لم يخترها أحد'}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Scoreboard */}
            <div className="rounded-3xl poster-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-black text-[#151B26] flex items-center gap-2">
                  <Trophy className="h-5 w-5 text-amber-500" />
                  الترتيب بعد الجولة {viewRound}
                </h3>
                {isHost && (
                  <button
                    type="button"
                    onClick={() => {
                      if (roundNumber >= totalRounds) {
                        setPhase('gameover');
                        playTone('win');
                      } else {
                        startRound(roundNumber + 1, usedQuestionIds);
                      }
                    }}
                    className="btn-mint rounded-xl px-5 py-2.5 text-xs font-black inline-flex items-center gap-1.5"
                  >
                    <span>{roundNumber >= totalRounds ? 'إعلان الفائز 🏆' : 'الجولة التالية ←'}</span>
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {sortedByScore.map((p, i) => (
                  <div key={p.id} className="rounded-xl border-2 border-[#151B26] bg-[#FAF6EE] p-3 flex items-center justify-between">
                    <span className="text-xs font-black truncate">
                      {i === 0 ? '👑 ' : `${i + 1}. `}
                      {p.name}
                    </span>
                    <span className="rounded-lg bg-[#5B21B6] px-2 py-0.5 text-xs font-black text-white">
                      {p.score}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* GAMEOVER */}
        {viewPhase === 'gameover' && (
          <div className="rounded-3xl poster-card p-8 text-center space-y-5 animate-pop-in">
            <Trophy className="h-14 w-14 text-amber-500 mx-auto" />
            <h1 className="font-display text-3xl sm:text-4xl font-black text-[#151B26]">
              🏆 بطل صندوق الأكاذيب: {sortedByScore[0]?.name} ({sortedByScore[0]?.score} نقطة!)
            </h1>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl mx-auto">
              {sortedByScore.map((p, i) => (
                <div key={p.id} className="rounded-2xl border-2 border-[#151B26] bg-[#FAF6EE] p-4">
                  <div className="text-xs font-black text-slate-500">المركز #{i + 1}</div>
                  <div className="font-display text-lg font-black text-[#151B26] mt-1">{p.name}</div>
                  <div className="text-base font-black text-[#0D7C66] mt-1">{p.score} نقطة</div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              {isHost && (
                <button
                  type="button"
                  onClick={() => {
                    setPlayers((prev) => prev.map((p) => ({ ...p, score: 0 })));
                    startRound(1, []);
                  }}
                  className="btn-mint rounded-xl px-6 py-3 text-sm font-black inline-flex items-center gap-2"
                >
                  <RotateCcw className="h-4 w-4" />
                  جولة جديدة
                </button>
              )}
              <Link to="/arena" className="btn-ghost-arena rounded-xl px-6 py-3 text-sm font-black inline-flex items-center gap-2">
                <ArrowRight className="h-4 w-4" />
                ساحة الألعاب
              </Link>
            </div>
          </div>
        )}
      </main>

      {/* GUEST JOIN MODAL */}
      {joinModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#151B26]/70 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleGuestJoinSubmit}
            className="w-full max-w-md rounded-3xl border-2 border-[#151B26] bg-white p-6 sm:p-7 shadow-[8px_8px_0px_#5B21B6] space-y-4 animate-pop-in"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-black text-[#151B26]">انضم لغرفة صندوق الأكاذيب 🎭</h2>
              <button type="button" onClick={() => setJoinModalOpen(false)} className="text-slate-500 hover:text-black">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div>
              <label className="text-xs font-black text-[#151B26]">رمز الغرفة (أو ألصق الرابط)</label>
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                placeholder="A B C 2 3 4"
                className="mt-1 w-full rounded-xl border-2 border-[#151B26] bg-[#FAF6EE] px-4 py-2.5 text-center font-mono text-base font-black tracking-widest uppercase"
              />
            </div>
            <div>
              <label className="text-xs font-black text-[#151B26]">اسمك في اللعبة</label>
              <input
                type="text"
                value={joinName}
                onChange={(e) => setJoinName(e.target.value)}
                placeholder="اكتب اسمك هنا"
                className="mt-1 w-full rounded-xl border-2 border-[#151B26] bg-[#FAF6EE] px-4 py-2.5 text-sm font-bold"
              />
            </div>
            <button type="submit" className="btn-mint w-full rounded-xl py-3 text-sm font-black">
              دخول الغرفة الآن 🌐
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
