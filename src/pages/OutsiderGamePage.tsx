import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Globe,
  ShieldCheck,
  Eye,
  EyeOff,
  Trophy,
  Plus,
  Send,
  Trash2,
  Vote,
  RotateCcw,
  ArrowRight,
  HelpCircle,
  X,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { RoomInviteBanner } from '../components/RoomInviteBanner';
import { OUTSIDER_CATEGORIES } from '../data/newGamesData';
import { useApp } from '../context/AppContext';
import {
  type BrokerId,
  type ConnectionStatus,
  type EncryptedEnvelope,
  type PeerCryptoContext,
  type RoomChannel,
  buildInviteUrl,
  clearRoomSession,
  connectRoomChannel,
  createPeerCryptoContext,
  decryptSecretPayload,
  encryptSecretPayload,
  generateRoomCode,
  getRoomParamsFromLocation,
  getTabClientId,
  loadRoomSession,
  normalizeRoomCode,
  saveRoomSession,
} from '../utils/multiplayer';
import { clearTabState, loadTabState, saveTabState } from '../utils/tabSession';

type OutPhase = 'landing' | 'lobby' | 'reveal' | 'questions' | 'voting' | 'outsider-guess' | 'gameover';

interface OutPlayer {
  id: string;
  clientId?: string;
  name: string;
  score: number;
  isOnline: boolean;
  ready: boolean;
  publicJwk?: JsonWebKey | null;
}

interface OutSecretCard {
  isOutsider: boolean;
  categoryTitle: string;
  secretTopic?: string;
  decoyHint?: string;
}

interface OutHintMsg {
  id: string;
  sender: string;
  text: string;
}

interface OutPublicState {
  roomCode: string;
  hostClientId: string;
  phase: OutPhase;
  categoryTitle: string;
  players: OutPlayer[];
  questionPairs: { asker: string; target: string }[];
  hints: OutHintMsg[];
  votedPlayerIds: string[];
  voteTallies: Record<string, number>;
  accusedId: string | null;
  outsiderPlayerIds: string[];
  outsiderChoices: string[];
  outsiderGuessedTopic: string | null;
  revealedTopic: string | null;
  outsiderWon: boolean;
}

export const OutsiderGamePage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, playTone, showToast } = useApp();

  const [tabClientId] = useState(() => getTabClientId('outsider'));
  const [playMode, setPlayMode] = useState<'local' | 'online'>('local');
  const [networkRole, setNetworkRole] = useState<'host' | 'guest'>('host');
  const [roomCode, setRoomCode] = useState(() => generateRoomCode());
  const [activeBroker, setActiveBroker] = useState<BrokerId>('e');
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');

  // Join Modal
  const [joinModalOpen, setJoinModalOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joinBroker, setJoinBroker] = useState<BrokerId>('e');
  const [joinName, setJoinName] = useState(() => user?.name || '');
  const [guestSynced, setGuestSynced] = useState(false);

  // Authoritative state
  const [phase, setPhase] = useState<OutPhase>('landing');
  const [players, setPlayers] = useState<OutPlayer[]>([]);
  const [hostNameInput, setHostNameInput] = useState(() => user?.name || 'المضيف');
  const [newLocalSeatName, setNewLocalSeatName] = useState('');
  const [selectedCatId, setSelectedCatId] = useState<string>('random');
  const [enableDecoyHint, setEnableDecoyHint] = useState<boolean>(true);

  const [activeCategoryTitle, setActiveCategoryTitle] = useState('');
  const [secretTopic, setSecretTopic] = useState('');
  const [activeDecoyHint, setActiveDecoyHint] = useState('');
  const [outsiderIds, setOutsiderIds] = useState<string[]>([]);
  const [outsiderChoices, setOutsiderChoices] = useState<string[]>([]);
  const [questionPairs, setQuestionPairs] = useState<{ asker: string; target: string }[]>([]);
  const [hints, setHints] = useState<OutHintMsg[]>([]);
  const [hintInput, setHintInput] = useState('');
  const [votesMap, setVotesMap] = useState<Record<string, string>>({});
  const [accusedId, setAccusedId] = useState<string | null>(null);
  const [outsiderGuessedTopic, setOutsiderGuessedTopic] = useState<string | null>(null);
  const [outsiderWon, setOutsiderWon] = useState(false);

  // Privacy UI state
  const [cardVisible, setCardVisible] = useState(false);
  const [localStepIdx, setLocalStepIdx] = useState(0);

  // Guest mirrors
  const [guestPublic, setGuestPublic] = useState<OutPublicState | null>(null);
  const [guestSecret, setGuestSecret] = useState<OutSecretCard | null>(null);

  const channelRef = useRef<RoomChannel | null>(null);
  const cryptoCtxRef = useRef<PeerCryptoContext | null>(null);
  const hostStateRef = useRef<any>({});
  const lastGuestRef = useRef<OutPublicState | null>(null);
  const latestActionsRef = useRef<any>({});

  const isHost = playMode === 'local' || networkRole === 'host';
  const inviteUrl = buildInviteUrl('/games/outsider/play', roomCode, activeBroker);

  useEffect(() => {
    createPeerCryptoContext().then((ctx) => {
      cryptoCtxRef.current = ctx;
    });
  }, []);

  // Hydrate URL / session
  useEffect(() => {
    const { room, broker } = getRoomParamsFromLocation(searchParams);
    if (!room) {
      const savedLocal = loadTabState<any>('outsider_local_v1');
      if (savedLocal && savedLocal.phase && savedLocal.phase !== 'landing') {
        setPlayMode('local');
        setPhase(savedLocal.phase);
        setPlayers(savedLocal.players || []);
        setSelectedCatId(savedLocal.selectedCatId || 'random');
        setEnableDecoyHint(savedLocal.enableDecoyHint ?? true);
        setActiveCategoryTitle(savedLocal.activeCategoryTitle || '');
        setSecretTopic(savedLocal.secretTopic || '');
        setActiveDecoyHint(savedLocal.activeDecoyHint || '');
        setOutsiderIds(savedLocal.outsiderIds || []);
        setOutsiderChoices(savedLocal.outsiderChoices || []);
        setQuestionPairs(savedLocal.questionPairs || []);
        setHints(savedLocal.hints || []);
        setVotesMap(savedLocal.votesMap || {});
        setAccusedId(savedLocal.accusedId || null);
        setOutsiderGuessedTopic(savedLocal.outsiderGuessedTopic || null);
        setOutsiderWon(Boolean(savedLocal.outsiderWon));
        setLocalStepIdx(savedLocal.localStepIdx || 0);
      }
      return;
    }

    const savedHost = loadRoomSession<any>('outsider', room, 'host');
    if (savedHost && savedHost.hostClientId === tabClientId) {
      setPlayMode('online');
      setNetworkRole('host');
      setRoomCode(room);
      setActiveBroker(savedHost.broker || broker);
      setPhase(savedHost.phase || 'lobby');
      setPlayers(savedHost.players || []);
      setSelectedCatId(savedHost.selectedCatId || 'random');
      setEnableDecoyHint(savedHost.enableDecoyHint ?? true);
      setActiveCategoryTitle(savedHost.activeCategoryTitle || '');
      setSecretTopic(savedHost.secretTopic || '');
      setActiveDecoyHint(savedHost.activeDecoyHint || '');
      setOutsiderIds(savedHost.outsiderIds || []);
      setOutsiderChoices(savedHost.outsiderChoices || []);
      setQuestionPairs(savedHost.questionPairs || []);
      setHints(savedHost.hints || []);
      setVotesMap(savedHost.votesMap || {});
      setAccusedId(savedHost.accusedId || null);
      setOutsiderGuessedTopic(savedHost.outsiderGuessedTopic || null);
      setOutsiderWon(Boolean(savedHost.outsiderWon));
      setCardVisible(Boolean(savedHost.cardVisible));
      return;
    }

    const savedGuest = loadRoomSession<{ name: string; broker?: BrokerId }>('outsider', room, 'guest');
    if (savedGuest) {
      const savedView = loadRoomSession<{
        guestPublic: OutPublicState | null;
        guestSecret: OutSecretCard | null;
        cardVisible?: boolean;
      }>('outsider', room, 'guest_view' as any);
      setPlayMode('online');
      setNetworkRole('guest');
      setRoomCode(room);
      setActiveBroker(savedGuest.broker || broker);
      setJoinCode(room);
      setJoinName(savedGuest.name);
      setPhase('lobby');
      if (savedView?.guestPublic) {
        lastGuestRef.current = savedView.guestPublic;
        setGuestPublic(savedView.guestPublic);
        setGuestSecret(savedView.guestSecret || null);
        setCardVisible(Boolean(savedView.cardVisible));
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

  const sendSecretCardToGuest = useCallback(
    async (
      targetPlayer: OutPlayer,
      catTitle: string,
      topic: string,
      hint: string,
      curOutsiders: string[],
      decoyOn: boolean
    ) => {
      if (!targetPlayer.isOnline || !targetPlayer.clientId || targetPlayer.clientId === tabClientId) return;
      const isOut = curOutsiders.includes(targetPlayer.id);
      const card: OutSecretCard = {
        isOutsider: isOut,
        categoryTitle: catTitle,
        ...(isOut ? (decoyOn ? { decoyHint: hint } : {}) : { secretTopic: topic }),
      };
      const envelope = await encryptSecretPayload(
        card,
        cryptoCtxRef.current,
        targetPlayer.publicJwk,
        `${roomCode}_${targetPlayer.clientId}`
      );
      channelRef.current?.send('OUT_PRIVATE', { targetClientId: targetPlayer.clientId, envelope }, 'host');
    },
    [roomCode, tabClientId]
  );

  const computeVoteTallies = (vMap: Record<string, string>) => {
    const tallies: Record<string, number> = {};
    Object.values(vMap).forEach((tid) => {
      tallies[tid] = (tallies[tid] ?? 0) + 1;
    });
    return tallies;
  };

  const buildPublicState = useCallback((): OutPublicState => {
    const showSecrets = phase === 'gameover';
    return {
      roomCode,
      hostClientId: tabClientId,
      phase,
      categoryTitle: activeCategoryTitle,
      players,
      questionPairs,
      hints: hints.slice(-20),
      votedPlayerIds: Object.keys(votesMap),
      voteTallies: phase === 'outsider-guess' || phase === 'gameover' ? computeVoteTallies(votesMap) : {},
      accusedId,
      outsiderPlayerIds: phase === 'outsider-guess' || showSecrets ? outsiderIds : [],
      outsiderChoices,
      outsiderGuessedTopic,
      revealedTopic: showSecrets ? secretTopic : null,
      outsiderWon,
    };
  }, [
    roomCode,
    tabClientId,
    phase,
    activeCategoryTitle,
    players,
    questionPairs,
    hints,
    votesMap,
    accusedId,
    outsiderIds,
    outsiderChoices,
    outsiderGuessedTopic,
    secretTopic,
    outsiderWon,
  ]);

  const broadcastState = useCallback(() => {
    if (playMode !== 'online' || networkRole !== 'host') return;
    channelRef.current?.send('OUT_STATE', buildPublicState(), 'host');
    saveRoomSession('outsider', roomCode, 'host', {
      hostClientId: tabClientId,
      broker: activeBroker,
      phase,
      players,
      selectedCatId,
      enableDecoyHint,
      activeCategoryTitle,
      secretTopic,
      activeDecoyHint,
      outsiderIds,
      outsiderChoices,
      questionPairs,
      hints,
      votesMap,
      accusedId,
      outsiderGuessedTopic,
      outsiderWon,
      cardVisible,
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
    selectedCatId,
    enableDecoyHint,
    activeCategoryTitle,
    secretTopic,
    activeDecoyHint,
    outsiderIds,
    outsiderChoices,
    questionPairs,
    hints,
    votesMap,
    accusedId,
    outsiderGuessedTopic,
    outsiderWon,
    cardVisible,
  ]);

  useEffect(() => {
    if (playMode === 'online' && networkRole === 'host' && phase !== 'landing') {
      broadcastState();
    }
  }, [playMode, networkRole, phase, broadcastState]);

  useEffect(() => {
    if (playMode === 'local' && phase !== 'landing') {
      saveTabState('outsider_local_v1', {
        phase,
        players,
        selectedCatId,
        enableDecoyHint,
        activeCategoryTitle,
        secretTopic,
        activeDecoyHint,
        outsiderIds,
        outsiderChoices,
        questionPairs,
        hints,
        votesMap,
        accusedId,
        outsiderGuessedTopic,
        outsiderWon,
        localStepIdx,
      });
    }
  }, [
    playMode,
    phase,
    players,
    selectedCatId,
    enableDecoyHint,
    activeCategoryTitle,
    secretTopic,
    activeDecoyHint,
    outsiderIds,
    outsiderChoices,
    questionPairs,
    hints,
    votesMap,
    accusedId,
    outsiderGuessedTopic,
    outsiderWon,
    localStepIdx,
  ]);

  const finishVotingPhase = useCallback(
    (curVotes: Record<string, string>, curPlayers: OutPlayer[], curOutsiders: string[]) => {
      const tallies = computeVoteTallies(curVotes);
      let topId: string | null = null;
      let maxV = 0;
      for (const p of curPlayers) {
        const count = tallies[p.id] ?? 0;
        if (count > maxV) {
          maxV = count;
          topId = p.id;
        }
      }
      setAccusedId(topId);

      // Move to Outsider final chance to guess the word (hijack mechanic!)
      if (topId && curOutsiders.includes(topId)) {
        // Caught! Give Outsider one hijack shot
        setPhase('outsider-guess');
        playTone('buzzer');
      } else {
        // Outsider evaded detection! Automatically wins + still let them optionally finish cleanly
        const updated = curPlayers.map((p) => {
          if (curOutsiders.includes(p.id)) return { ...p, score: p.score + 800 };
          return p;
        });
        setPlayers(updated);
        setOutsiderWon(true);
        setPhase('gameover');
        playTone('win');
      }
    },
    [playTone]
  );

  const resolveOutsiderGuess = useCallback(
    (pickedTopic: string, trueTopic: string, curPlayers: OutPlayer[], curOutsiders: string[], curVotes: Record<string, string>) => {
      const guessedRight = pickedTopic === trueTopic;
      setOutsiderGuessedTopic(pickedTopic);
      const updated = curPlayers.map((p) => {
        if (curOutsiders.includes(p.id)) {
          return guessedRight ? { ...p, score: p.score + 700 } : p;
        }
        const votedOut = curOutsiders.includes(curVotes[p.id]);
        return votedOut ? { ...p, score: p.score + 500 } : p;
      });
      setPlayers(updated);
      setOutsiderWon(guessedRight);
      setPhase('gameover');
      playTone('win');
    },
    [playTone]
  );

  hostStateRef.current = {
    phase,
    players,
    activeCategoryTitle,
    secretTopic,
    activeDecoyHint,
    outsiderIds,
    enableDecoyHint,
    votesMap,
  };

  latestActionsRef.current.broadcastNow = broadcastState;
  latestActionsRef.current.handleHostMessage = (env: { type: string; payload: any; senderId: string }) => {
    const st = hostStateRef.current;
    if (env.type === 'OUT_JOIN') {
      const { name, publicJwk } = env.payload as { name: string; publicJwk?: JsonWebKey | null };
      const cleanName = (name || 'ضيف').trim().slice(0, 22);
      const cur: OutPlayer[] = st.players || [];
      const idx = cur.findIndex((p) => p.clientId === env.senderId);
      if (idx >= 0) {
        const next = [...cur];
        next[idx] = { ...next[idx], name: cleanName, isOnline: true, publicJwk: publicJwk ?? next[idx].publicJwk };
        setPlayers(next);
        if (st.phase !== 'lobby' && st.secretTopic) {
          sendSecretCardToGuest(next[idx], st.activeCategoryTitle, st.secretTopic, st.activeDecoyHint, st.outsiderIds, st.enableDecoyHint);
        }
      } else if (cur.length < 12) {
        const np: OutPlayer = {
          id: `op-${env.senderId}`,
          clientId: env.senderId,
          name: cleanName,
          score: 0,
          isOnline: true,
          ready: false,
          publicJwk: publicJwk || null,
        };
        setPlayers([...cur, np]);
        playTone('correct');
        showToast(`🟢 انضم «${cleanName}» للجلسة!`, 'success');
      }
      return;
    }

    if (env.type === 'OUT_SYNC_REQ') {
      broadcastState();
      return;
    }

    if (env.type === 'OUT_READY' && st.phase === 'reveal') {
      const cur: OutPlayer[] = st.players || [];
      const next = cur.map((p) => (p.clientId === env.senderId ? { ...p, ready: true } : p));
      setPlayers(next);
      playTone('click');
      if (next.filter((p) => p.isOnline).every((p) => p.ready)) {
        setPhase('questions');
      }
      return;
    }

    if (env.type === 'OUT_HINT' && st.phase === 'questions') {
      const { text } = env.payload as { text: string };
      const senderP = (st.players as OutPlayer[]).find((p) => p.clientId === env.senderId);
      if (!senderP || !text?.trim()) return;
      setHints((prev) => [...prev, { id: `h-${Date.now()}`, sender: senderP.name, text: text.trim() }]);
      playTone('click');
      return;
    }

    if (env.type === 'OUT_VOTE' && st.phase === 'voting') {
      const { targetId } = env.payload as { targetId: string };
      const senderP = (st.players as OutPlayer[]).find((p) => p.clientId === env.senderId);
      if (!senderP || !targetId) return;
      const nextVotes = { ...st.votesMap, [senderP.id]: targetId };
      setVotesMap(nextVotes);
      playTone('click');
      const onlineIds = (st.players as OutPlayer[]).filter((p) => p.isOnline).map((p) => p.id);
      if (onlineIds.length > 0 && onlineIds.every((id) => Boolean(nextVotes[id]))) {
        finishVotingPhase(nextVotes, st.players, st.outsiderIds);
      }
      return;
    }

    if (env.type === 'OUT_HIJACK_PICK' && st.phase === 'outsider-guess') {
      const { topic } = env.payload as { topic: string };
      const senderP = (st.players as OutPlayer[]).find((p) => p.clientId === env.senderId);
      if (!senderP || !st.outsiderIds.includes(senderP.id)) return;
      resolveOutsiderGuess(topic, st.secretTopic, st.players, st.outsiderIds, st.votesMap);
    }
  };

  // Connect online channel
  const isOnlineActive = playMode === 'online' && phase !== 'landing' && Boolean(roomCode);
  useEffect(() => {
    if (!isOnlineActive) return;
    channelRef.current?.close();
    const ch = connectRoomChannel({
      game: 'outsider',
      roomCode,
      role: networkRole,
      clientId: tabClientId,
      preferredBroker: activeBroker,
      onStatus: (st, br) => {
        setConnectionStatus(st);
        setActiveBroker(br);
        if (st === 'connected' && networkRole === 'guest') {
          const saved = loadRoomSession<{ name: string }>('outsider', roomCode, 'guest');
          if (saved) {
            ch.send('OUT_JOIN', { name: saved.name, publicJwk: cryptoCtxRef.current?.publicJwk || null }, 'guest');
          } else {
            ch.send('OUT_SYNC_REQ', {}, 'guest');
          }
        }
        if (st === 'connected' && networkRole === 'host') {
          latestActionsRef.current.broadcastNow?.();
        }
      },
      onMessage: async (env) => {
        if (networkRole === 'host') {
          latestActionsRef.current.handleHostMessage?.(env);
        } else if (env.type === 'OUT_STATE') {
          const incoming = env.payload as OutPublicState;
          const prev = lastGuestRef.current;
          lastGuestRef.current = incoming;
          setGuestPublic(incoming);
          setGuestSynced(true);
          if (prev?.phase !== incoming.phase) {
            if (incoming.phase === 'reveal') setCardVisible(false);
            if (incoming.phase === 'gameover') playTone('win');
            else if (incoming.phase === 'outsider-guess') playTone('buzzer');
          }
        } else if (env.type === 'OUT_PRIVATE') {
          const { targetClientId, envelope } = env.payload as {
            targetClientId: string;
            envelope: EncryptedEnvelope;
          };
          if (targetClientId !== tabClientId) return;
          const decrypted = await decryptSecretPayload<OutSecretCard>(
            envelope,
            cryptoCtxRef.current,
            `${roomCode}_${tabClientId}`
          );
          if (decrypted) setGuestSecret(decrypted);
        } else if (env.type === 'OUT_KICKED') {
          const { targetClientId } = env.payload as { targetClientId: string };
          if (targetClientId === tabClientId) {
            clearRoomSession('outsider', roomCode);
            clearRoomSession('outsider', roomCode, 'guest_view' as any);
            setGuestPublic(null);
            setGuestSecret(null);
            setPlayMode('local');
            setSearchParams({});
            setPhase('landing');
            showToast('تمت إزالتك من الغرفة.', 'warning');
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

  useEffect(() => {
    if (!isOnlineActive || networkRole !== 'guest' || guestSynced || connectionStatus !== 'connected') {
      return;
    }
    const iv = setInterval(() => {
      const saved = loadRoomSession<{ name: string }>('outsider', roomCode, 'guest');
      if (saved) {
        channelRef.current?.send(
          'OUT_JOIN',
          { name: saved.name, publicJwk: cryptoCtxRef.current?.publicJwk || null },
          'guest'
        );
      } else {
        channelRef.current?.send('OUT_SYNC_REQ', {}, 'guest');
      }
    }, 2500);
    return () => clearInterval(iv);
  }, [isOnlineActive, networkRole, guestSynced, connectionStatus, roomCode]);

  useEffect(() => {
    if (!isOnlineActive || networkRole !== 'guest' || !guestPublic) return;
    saveRoomSession('outsider', roomCode, 'guest_view' as any, {
      guestPublic,
      guestSecret,
      cardVisible,
    });
  }, [isOnlineActive, networkRole, roomCode, guestPublic, guestSecret, cardVisible]);

  // Actions
  const handleHostCreateOnline = () => {
    playTone('click');
    clearTabState('outsider_local_v1');
    const code = generateRoomCode();
    const hName = (hostNameInput || user?.name || 'المضيف').trim();
    const initPlayers: OutPlayer[] = [
      { id: `host-${tabClientId}`, clientId: tabClientId, name: hName, score: 0, isOnline: true, ready: false },
    ];
    saveRoomSession('outsider', code, 'host', {
      hostClientId: tabClientId,
      broker: 'e',
      phase: 'lobby',
      players: initPlayers,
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
    clearTabState('outsider_local_v1');
    saveRoomSession('outsider', cleanCode, 'guest', { name: cleanName, broker: joinBroker });
    setPlayMode('online');
    setNetworkRole('guest');
    setRoomCode(cleanCode);
    setActiveBroker(joinBroker);
    setGuestPublic(null);
    setGuestSecret(null);
    setGuestSynced(false);
    setJoinModalOpen(false);
    setPhase('lobby');
    setSearchParams(joinBroker !== 'e' ? { room: cleanCode, b: joinBroker } : { room: cleanCode });
  };

  const handleLeaveRoom = () => {
    playTone('click');
    channelRef.current?.close();
    clearRoomSession('outsider', roomCode);
    clearRoomSession('outsider', roomCode, 'guest_view' as any);
    clearTabState('outsider_local_v1');
    setGuestPublic(null);
    setGuestSecret(null);
    setPlayMode('local');
    setNetworkRole('host');
    setSearchParams({});
    setPhase('landing');
  };

  const addLocalSeat = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newLocalSeatName.trim();
    if (!clean || players.length >= 12) return;
    playTone('correct');
    setPlayers((prev) => [
      ...prev,
      { id: `oloc-${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, name: clean, score: 0, isOnline: false, ready: true },
    ]);
    setNewLocalSeatName('');
  };

  const startRound = async () => {
    if (players.length < 3) {
      showToast('تحتاج ٣ لاعبين على الأقل للعب «من برا السالفة؟»!', 'warning');
      return;
    }
    const cat =
      selectedCatId === 'random'
        ? OUTSIDER_CATEGORIES[Math.floor(Math.random() * OUTSIDER_CATEGORIES.length)]
        : OUTSIDER_CATEGORIES.find((c) => c.id === selectedCatId) || OUTSIDER_CATEGORIES[0];
    const shuffledTopics = [...cat.topics].sort(() => Math.random() - 0.5);
    const chosenTopic = shuffledTopics[0];
    const choices = shuffledTopics.slice(0, 6).sort(() => Math.random() - 0.5);

    const pickedOutsiderIdx = Math.floor(Math.random() * players.length);
    const outId = players[pickedOutsiderIdx].id;

    // Build circular Q&A pairs
    const shuffledOrder = [...players].sort(() => Math.random() - 0.5);
    const pairs = shuffledOrder.map((p, i) => ({
      asker: p.name,
      target: shuffledOrder[(i + 1) % shuffledOrder.length].name,
    }));

    const resetReady = players.map((p) => ({ ...p, ready: !p.isOnline }));
    setPlayers(resetReady);
    setActiveCategoryTitle(`${cat.emoji} ${cat.title}`);
    setSecretTopic(chosenTopic);
    setActiveDecoyHint(cat.decoyHint);
    setOutsiderIds([outId]);
    setOutsiderChoices(choices);
    setQuestionPairs(pairs);
    setHints([]);
    setVotesMap({});
    setAccusedId(null);
    setOutsiderGuessedTopic(null);
    setOutsiderWon(false);
    setCardVisible(false);
    setLocalStepIdx(0);
    setPhase('reveal');
    playTone('buzzer');

    if (playMode === 'online') {
      for (const p of resetReady) {
        await sendSecretCardToGuest(p, `${cat.emoji} ${cat.title}`, chosenTopic, cat.decoyHint, [outId], enableDecoyHint);
      }
    }
  };

  const viewPhase: OutPhase =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.phase : phase;
  const viewPlayers: OutPlayer[] =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.players : players;
  const viewCategoryTitle =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.categoryTitle : activeCategoryTitle;
  const viewPairs =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.questionPairs : questionPairs;
  const viewHints =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.hints : hints;
  const viewVotedIds =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.votedPlayerIds : Object.keys(votesMap);
  const viewVoteTallies =
    playMode === 'online' && networkRole === 'guest' && guestPublic
      ? guestPublic.voteTallies
      : computeVoteTallies(votesMap);
  const viewOutsiderIds =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.outsiderPlayerIds : outsiderIds;
  const viewOutsiderChoices =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.outsiderChoices : outsiderChoices;
  const viewRevealedTopic =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.revealedTopic : secretTopic;
  const viewOutsiderWon =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.outsiderWon : outsiderWon;

  const myPlayer = viewPlayers.find((p) => p.clientId === tabClientId) || null;
  const mySecret: OutSecretCard | null =
    playMode === 'online' && networkRole === 'guest'
      ? guestSecret
      : myPlayer
        ? {
            isOutsider: outsiderIds.includes(myPlayer.id),
            categoryTitle: activeCategoryTitle,
            ...(outsiderIds.includes(myPlayer.id)
              ? enableDecoyHint
                ? { decoyHint: activeDecoyHint }
                : {}
              : { secretTopic }),
          }
        : null;

  const iAmOutsider = myPlayer ? viewOutsiderIds.includes(myPlayer.id) : false;

  const submitHint = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = hintInput.trim();
    if (!clean) return;
    setHintInput('');
    playTone('click');
    if (networkRole === 'host') {
      setHints((prev) => [...prev, { id: `h-${Date.now()}`, sender: myPlayer?.name || 'المضيف', text: clean }]);
    } else {
      channelRef.current?.send('OUT_HINT', { text: clean }, 'guest');
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar variant="game" />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 py-8">
        {playMode === 'online' && viewPhase !== 'landing' && (
          <RoomInviteBanner
            roomCode={roomCode}
            inviteUrl={inviteUrl}
            gameTitle="من برا السالفة؟"
            status={connectionStatus}
            role={networkRole}
            onlineCount={Math.max(1, viewPlayers.filter((p) => p.isOnline).length)}
            compact={viewPhase !== 'lobby'}
            onSyncRequest={() => channelRef.current?.send('OUT_SYNC_REQ', {}, 'guest')}
            onCopySuccess={(msg) => showToast(msg, 'success')}
          />
        )}

        {playMode === 'online' && networkRole === 'guest' && !guestSynced && (
          <div className="mb-6 rounded-3xl poster-card p-8 text-center animate-pop-in">
            <Globe className="h-10 w-10 text-[#0D7C66] animate-spin mx-auto" />
            <h2 className="mt-3 font-display text-2xl font-black text-[#151B26]">
              جاري الدخول لغرفة «من برا السالفة؟» ({roomCode})...
            </h2>
            <button type="button" onClick={handleLeaveRoom} className="btn-ghost-arena mt-4 rounded-xl px-5 py-2 text-xs font-black">
              مغادرة الغرفة
            </button>
          </div>
        )}

        {/* LANDING */}
        {viewPhase === 'landing' && (
          <div className="space-y-8 animate-pop-in">
            <div className="text-center max-w-2xl mx-auto">
              <span className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#151B26] bg-[#C4EFE0] px-3.5 py-1 text-xs font-black text-[#0A6656]">
                <ShieldCheck className="h-3.5 w-3.5" />
                جديد من ابتكار «من أول» · تشفير E2EE 🔐 · ٣–١٢ لاعباً
              </span>
              <h1 className="mt-3 font-display text-4xl sm:text-5xl font-black text-[#151B26]">
                من برا السالفة؟ 🕵️‍♂️
              </h1>
              <p className="mt-2.5 text-sm sm:text-base font-medium text-slate-600">
                الكل يستلم نفس الموضوع السري على جواله ما عدا «المندسّ»! استجوبوا بعض، صوّتوا عليه، ولو كُشف يملك فرصة أخيرة لخطف الفوز إذا خمّن السالفة!
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="rounded-3xl poster-card p-6 border-2 border-[#151B26] shadow-[6px_6px_0px_#0D7C66] flex flex-col justify-between">
                <div>
                  <h2 className="font-display text-2xl font-black text-[#151B26]">افتح غرفة أونلاين 🌐</h2>
                  <p className="mt-1.5 text-xs font-semibold text-slate-600">
                    كل لاعب يفتح جواله وتوزّع الكلمات السرية مشفّرة تلقائياً — وأنت تلعب معهم بدون مذيع منفصل!
                  </p>
                  <input
                    type="text"
                    value={hostNameInput}
                    onChange={(e) => setHostNameInput(e.target.value)}
                    placeholder="اسمك على الطاولة"
                    className="mt-3 w-full rounded-xl border-2 border-[#151B26] bg-[#FAF6EE] px-3 py-2 text-xs font-bold"
                  />
                </div>
                <button type="button" onClick={handleHostCreateOnline} className="btn-mint mt-5 w-full rounded-xl py-3 text-sm font-black">
                  إنشاء غرفة بالرابط 🌐
                </button>
              </div>

              <div className="rounded-3xl poster-card p-6 border-2 border-[#151B26] shadow-[6px_6px_0px_#5B21B6] flex flex-col justify-between">
                <div>
                  <h2 className="font-display text-2xl font-black text-[#151B26]">انضم برمز الغرفة 🔑</h2>
                  <p className="mt-1.5 text-xs font-semibold text-slate-600">
                    أدخل رمز الغرفة الذي أرسله صديقك واستلم بطاقتك السرية فوراً.
                  </p>
                </div>
                <button type="button" onClick={() => setJoinModalOpen(true)} className="btn-lavender mt-5 w-full rounded-xl py-3 text-sm font-black">
                  انضم برمز المضيف 🔑
                </button>
              </div>

              <div className="rounded-3xl poster-card p-6 border-2 border-[#151B26] shadow-[6px_6px_0px_#D6452D] flex flex-col justify-between">
                <div>
                  <h2 className="font-display text-2xl font-black text-[#151B26]">طاولة محلية 📱</h2>
                  <p className="mt-1.5 text-xs font-semibold text-slate-600">
                    مرّروا الجوال على الجلسة بخصوصية تامة لكشف دور كل لاعب والتصويت.
                  </p>
                </div>
                <button type="button" onClick={handleHostCreateLocal} className="btn-coral mt-5 w-full rounded-xl py-3 text-sm font-black">
                  ابدأ على نفس الجهاز 📱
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
                  <h1 className="font-display text-2xl font-black text-[#151B26]">
                    مجلس «من برا السالفة؟» ({viewPlayers.length} / ١٢)
                  </h1>
                  <p className="text-xs font-bold text-slate-500 mt-1">مطلوب ٣ لاعبين على الأقل للانطلاق</p>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={handleLeaveRoom} className="btn-ghost-arena rounded-xl px-4 py-2 text-xs font-black text-rose-700">
                    خروج
                  </button>
                  {isHost && (
                    <button type="button" onClick={startRound} className="btn-mint rounded-xl px-5 py-2.5 text-xs sm:text-sm font-black inline-flex items-center gap-1.5">
                      <Sparkles className="h-4 w-4" />
                      وزّع السالفة وابدأ 🕵️
                    </button>
                  )}
                </div>
              </div>

              {isHost && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-2xl border-2 border-[#151B26] bg-[#FAF6EE] p-4 space-y-2.5">
                    <label className="text-xs font-black text-[#151B26]">اختر تصنيف السالفة</label>
                    <select
                      value={selectedCatId}
                      onChange={(e) => setSelectedCatId(e.target.value)}
                      className="w-full rounded-xl border-2 border-[#151B26] bg-white px-3 py-2 text-xs font-black"
                    >
                      <option value="random">🎲 عشوائي من كل التصنيفات (١٦٠ موضوع)</option>
                      {OUTSIDER_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.emoji} {c.title}
                        </option>
                      ))}
                    </select>
                    <label className="flex items-center gap-2 text-xs font-bold text-[#151B26] cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={enableDecoyHint}
                        onChange={(e) => setEnableDecoyHint(e.target.checked)}
                        className="h-4 w-4 accent-[#0D7C66]"
                      />
                      إعطاء المندسّ تلميحاً عاماً (وضع المُضلِّل الذكي)
                    </label>
                  </div>

                  <form onSubmit={addLocalSeat} className="rounded-2xl border-2 border-[#151B26] bg-[#FAF6EE] p-4 space-y-2.5">
                    <label className="text-xs font-black text-[#151B26]">إضافة مقعد إضافي بدون جوال</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newLocalSeatName}
                        onChange={(e) => setNewLocalSeatName(e.target.value)}
                        placeholder="اسم اللاعب..."
                        className="flex-1 rounded-xl border-2 border-[#151B26] bg-white px-3 py-2 text-xs font-bold"
                      />
                      <button type="submit" className="btn-ink rounded-xl px-4 py-2 text-xs font-black inline-flex items-center gap-1">
                        <Plus className="h-3.5 w-3.5" />
                        إضافة
                      </button>
                    </div>
                  </form>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {viewPlayers.map((p) => (
                  <div key={p.id} className={`rounded-2xl border-2 border-[#151B26] p-3 text-center relative ${p.clientId === tabClientId ? 'bg-[#E6F7F2]' : 'bg-white'}`}>
                    {isHost && p.clientId !== tabClientId && (
                      <button
                        type="button"
                        onClick={() => setPlayers((prev) => prev.filter((x) => x.id !== p.id))}
                        className="absolute top-2 left-2 text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <div className="text-lg">{p.isOnline ? '🌐' : '📱'}</div>
                    <div className="mt-1 font-display text-sm font-black text-[#151B26]">{p.name}</div>
                    <div className="text-[11px] font-bold text-[#0D7C66]">{p.score} نقطة</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* SECRET REVEAL PHASE */}
        {viewPhase === 'reveal' && (
          <div className="max-w-xl mx-auto rounded-3xl poster-card p-6 sm:p-8 text-center space-y-5 animate-pop-in">
            <span className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#151B26] bg-[#C4EFE0] px-3 py-1 text-xs font-black text-[#0A6656]">
              🔒 بطاقة سرية مشفرة · {viewCategoryTitle}
            </span>

            {playMode === 'local' ? (
              <>
                <h2 className="font-display text-2xl font-black text-[#151B26]">
                  أعطوا الجوال للاعب «{players[localStepIdx]?.name}»
                </h2>
                {cardVisible ? (
                  <div
                    className={`rounded-2xl border-2 border-[#151B26] p-6 space-y-2 ${
                      outsiderIds.includes(players[localStepIdx]?.id) ? 'bg-[#FBE5D2]' : 'bg-[#E6F7F2]'
                    }`}
                  >
                    {outsiderIds.includes(players[localStepIdx]?.id) ? (
                      <>
                        <div className="text-2xl font-black text-[#B93822]">🕵️‍♂️ أنت برا السالفة!</div>
                        <p className="text-xs font-bold text-slate-700">
                          حاول تفهم الموضوع من أسئلة البقية ولا ينكشف أمرك!
                        </p>
                        {enableDecoyHint && (
                          <div className="rounded-lg bg-white/80 p-2 text-xs font-black text-[#151B26]">
                            تلميح: {activeDecoyHint}
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="text-xs font-black text-[#0D7C66]">أنت داخل السالفة — الموضوع السري هو:</div>
                        <div className="font-display text-3xl font-black text-[#151B26]">{secretTopic}</div>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setCardVisible(false);
                        if (localStepIdx + 1 < players.length) {
                          setLocalStepIdx(localStepIdx + 1);
                        } else {
                          setPhase('questions');
                        }
                      }}
                      className="btn-ink mt-4 w-full rounded-xl py-3 text-sm font-black"
                    >
                      أخفيت بطاقتي — التالي ←
                    </button>
                  </div>
                ) : (
                  <button type="button" onClick={() => setCardVisible(true)} className="btn-mint w-full rounded-xl py-4 text-sm font-black inline-flex items-center justify-center gap-2">
                    <Eye className="h-4 w-4" />
                    اضغط لكشف بطاقتك السرية
                  </button>
                )}
              </>
            ) : (
              <>
                <h2 className="font-display text-2xl font-black text-[#151B26]">أهلاً {myPlayer?.name}</h2>
                {cardVisible && mySecret ? (
                  <div className={`rounded-2xl border-2 border-[#151B26] p-6 space-y-3 ${mySecret.isOutsider ? 'bg-[#FBE5D2]' : 'bg-[#E6F7F2]'}`}>
                    {mySecret.isOutsider ? (
                      <>
                        <div className="text-2xl font-black text-[#B93822]">🕵️‍♂️ أنت برا السالفة!</div>
                        <p className="text-xs font-bold text-slate-700">تظاهر إنك فاهم الموضوع واسأل بذكاء حتى ما تصوّت عليك الطاولة!</p>
                        {mySecret.decoyHint && (
                          <div className="rounded-lg border border-[#151B26]/20 bg-white/80 p-2 text-xs font-black">
                            تلميح عام: {mySecret.decoyHint}
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="text-xs font-black text-[#0D7C66]">السالفة السرية عندكم هي:</div>
                        <div className="font-display text-3xl font-black text-[#151B26]">{mySecret.secretTopic}</div>
                      </>
                    )}
                    <div className="flex gap-2 justify-center pt-2">
                      <button type="button" onClick={() => setCardVisible(false)} className="btn-ghost-arena rounded-xl px-4 py-2 text-xs font-black inline-flex items-center gap-1">
                        <EyeOff className="h-3.5 w-3.5" />
                        أخفِها
                      </button>
                      {!myPlayer?.ready && (
                        <button
                          type="button"
                          onClick={() => {
                            if (networkRole === 'host') {
                              setPlayers((prev) => prev.map((p) => (p.clientId === tabClientId ? { ...p, ready: true } : p)));
                            } else {
                              channelRef.current?.send('OUT_READY', {}, 'guest');
                            }
                            playTone('correct');
                          }}
                          className="btn-mint rounded-xl px-5 py-2 text-xs font-black"
                        >
                          عرفت بطاقتي — جاهز ✓
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <button type="button" onClick={() => setCardVisible(true)} className="btn-mint w-full rounded-xl py-4 text-sm font-black inline-flex items-center justify-center gap-2">
                    <Eye className="h-4 w-4" />
                    اكشف بطاقتي السرية على شاشتي
                  </button>
                )}

                <div className="text-xs font-bold text-slate-600">
                  جاهزية اللاعبين: {viewPlayers.filter((p) => p.ready).length} / {viewPlayers.length}
                </div>

                {isHost && (
                  <button type="button" onClick={() => setPhase('questions')} className="btn-coral rounded-xl px-6 py-3 text-sm font-black">
                    بدء جولة الأسئلة والنقاش 🎙️
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {/* QUESTIONS & CLUES */}
        {viewPhase === 'questions' && (
          <div className="space-y-6 animate-pop-in">
            <div className="rounded-3xl poster-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-black text-[#0D7C66]">{viewCategoryTitle}</span>
                  <h2 className="font-display text-2xl font-black text-[#151B26]">ترتيب الأسئلة المباشرة 🎯</h2>
                </div>
                {isHost && (
                  <button
                    type="button"
                    onClick={() => {
                      setVotesMap({});
                      setLocalStepIdx(0);
                      setPhase('voting');
                      playTone('buzzer');
                    }}
                    className="btn-coral rounded-xl px-5 py-2.5 text-xs sm:text-sm font-black inline-flex items-center gap-1.5"
                  >
                    <Vote className="h-4 w-4" />
                    بدء التصويت على المندسّ
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {viewPairs.map((pair, idx) => (
                  <div key={idx} className="rounded-2xl border-2 border-[#151B26] bg-[#FAF6EE] p-3.5 text-xs font-bold">
                    <span className="text-[#5B21B6] font-black">{pair.asker}</span> يسأل 👈{' '}
                    <span className="text-[#D6452D] font-black">{pair.target}</span>
                  </div>
                ))}
              </div>

              {playMode === 'online' && (
                <div className="pt-3 border-t border-[#151B26]/10 space-y-3">
                  <div className="text-xs font-black text-slate-600">تلميحات مكتوبة سريعة (للي يلعبون بدون صوت):</div>
                  <div className="max-h-36 overflow-y-auto space-y-1.5 rounded-xl border border-[#151B26]/20 bg-[#FAF6EE] p-3">
                    {viewHints.length === 0 ? (
                      <div className="text-[11px] font-bold text-slate-400">أرسل تلميحاً مبهماً يثبت أنك داخل السالفة...</div>
                    ) : (
                      viewHints.map((h) => (
                        <div key={h.id} className="text-xs font-bold">
                          <span className="text-[#0D7C66] font-black">{h.sender}: </span>
                          <span>{h.text}</span>
                        </div>
                      ))
                    )}
                  </div>
                  <form onSubmit={submitHint} className="flex gap-2">
                    <input
                      type="text"
                      value={hintInput}
                      onChange={(e) => setHintInput(e.target.value)}
                      placeholder="اكتب سؤالاً أو وصفاً قصيراً..."
                      className="flex-1 rounded-xl border-2 border-[#151B26] bg-white px-3 py-2 text-xs font-bold"
                    />
                    <button type="submit" className="btn-ink rounded-xl px-4 py-2 text-xs font-black inline-flex items-center gap-1">
                      <Send className="h-3.5 w-3.5" />
                      إرسال
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        )}

        {/* VOTING */}
        {viewPhase === 'voting' && (
          <div className="rounded-3xl poster-card p-6 sm:p-8 space-y-5 animate-pop-in">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-black text-[#151B26]">من تشكّ إنه برا السالفة؟ 🗳️</h2>
                {playMode === 'local' ? (
                  <p className="text-xs font-black text-[#D6452D] mt-1">
                    دور التصويت: «{players[localStepIdx]?.name}»
                  </p>
                ) : (
                  <p className="text-xs font-bold text-slate-600 mt-1">
                    صوّتوا: {viewVotedIds.length} / {viewPlayers.length}
                  </p>
                )}
              </div>
              {isHost && playMode === 'online' && (
                <button
                  type="button"
                  onClick={() => finishVotingPhase(votesMap, players, outsiderIds)}
                  className="btn-coral rounded-xl px-4 py-2 text-xs font-black"
                >
                  حسم التصويت الآن
                </button>
              )}
            </div>

            {playMode === 'online' && myPlayer && viewVotedIds.includes(myPlayer.id) ? (
              <div className="text-center py-6 space-y-2">
                <CheckCircle2 className="h-10 w-10 text-[#0D7C66] mx-auto" />
                <div className="font-display text-lg font-black">تم تسجيل تصويتك! بانتظار البقية...</div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {viewPlayers.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      if (playMode === 'local') {
                        const voter = players[localStepIdx];
                        if (!voter || voter.id === p.id) return;
                        const nextVotes = { ...votesMap, [voter.id]: p.id };
                        setVotesMap(nextVotes);
                        playTone('click');
                        if (localStepIdx + 1 < players.length) setLocalStepIdx(localStepIdx + 1);
                        else finishVotingPhase(nextVotes, players, outsiderIds);
                      } else if (networkRole === 'host') {
                        if (!myPlayer) return;
                        const nextVotes = { ...votesMap, [myPlayer.id]: p.id };
                        setVotesMap(nextVotes);
                        playTone('click');
                        const onlineIds = players.filter((x) => x.isOnline).map((x) => x.id);
                        if (onlineIds.length > 0 && onlineIds.every((id) => Boolean(nextVotes[id]))) {
                          finishVotingPhase(nextVotes, players, outsiderIds);
                        }
                      } else {
                        channelRef.current?.send('OUT_VOTE', { targetId: p.id }, 'guest');
                        playTone('click');
                      }
                    }}
                    className="rounded-2xl border-2 border-[#151B26] bg-[#FAF6EE] p-4 text-center font-display text-base font-black text-[#151B26] hover:bg-[#FBE5D2] transition"
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* OUTSIDER FINAL GUESS HIJACK */}
        {viewPhase === 'outsider-guess' && (
          <div className="rounded-3xl border-2 border-[#151B26] bg-[#1B162A] p-6 sm:p-8 text-white space-y-5 shadow-[8px_8px_0px_#D6452D] animate-pop-in">
            <div className="text-center space-y-2">
              <HelpCircle className="h-10 w-10 text-[#F4C95D] mx-auto" />
              <h2 className="font-display text-2xl sm:text-3xl font-black">
                انكشف المندسّ «{viewPlayers.find((p) => viewOutsiderIds.includes(p.id))?.name}»! 🎯
              </h2>
              <p className="text-xs sm:text-sm font-bold text-[#C4EFE0]">
                لكن باقي له فرصة أخيرة لخطف الفوز إذا خَمّن وش كانت السالفة الحقيقية من بين الخيارات الستة!
              </p>
            </div>

            {iAmOutsider || playMode === 'local' ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {viewOutsiderChoices.map((choice) => (
                  <button
                    key={choice}
                    type="button"
                    onClick={() => {
                      if (playMode === 'local' || networkRole === 'host') {
                        resolveOutsiderGuess(choice, secretTopic, players, outsiderIds, votesMap);
                      } else {
                        channelRef.current?.send('OUT_HIJACK_PICK', { topic: choice }, 'guest');
                      }
                    }}
                    className="rounded-2xl border-2 border-[#F4C95D] bg-white/10 p-4 font-display text-base font-black text-white hover:bg-[#D6452D] transition"
                  >
                    {choice}
                  </button>
                ))}
              </div>
            ) : (
              <div className="text-center py-4 text-sm font-black text-amber-300">
                بانتظار المندسّ يختار تخمينه للسالفة... ⏳
              </div>
            )}
          </div>
        )}

        {/* GAMEOVER */}
        {viewPhase === 'gameover' && (
          <div className="rounded-3xl poster-card p-8 text-center space-y-5 animate-pop-in">
            <Trophy className="h-14 w-14 text-amber-500 mx-auto" />
            <h1 className="font-display text-3xl sm:text-4xl font-black text-[#151B26]">
              {viewOutsiderWon
                ? '🕵️‍♂️ انتصر المندسّ في هذه الجولة!'
                : '🎉 كشف أهل السالفة المندسّ بنجاح!'}
            </h1>
            <div className="inline-block rounded-2xl border-2 border-[#151B26] bg-[#C4EFE0] px-6 py-3 font-black text-[#064E3B]">
              السالفة كانت: «{viewRevealedTopic}» · المندسّ: «
              {viewPlayers
                .filter((p) => viewOutsiderIds.includes(p.id))
                .map((p) => p.name)
                .join('، ')}
              »
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-2xl mx-auto">
              {[...viewPlayers]
                .sort((a, b) => b.score - a.score)
                .map((p) => (
                  <div key={p.id} className="rounded-xl border-2 border-[#151B26] bg-[#FAF6EE] p-3">
                    <div className="font-display text-sm font-black text-[#151B26]">{p.name}</div>
                    <div className="text-xs font-black text-[#0D7C66] mt-1">{p.score} نقطة</div>
                    {(viewVoteTallies[p.id] ?? 0) > 0 && (
                      <div className="text-[10px] font-bold text-[#B93822] mt-0.5">
                        أصوات ضده: {viewVoteTallies[p.id]}
                      </div>
                    )}
                  </div>
                ))}
            </div>
            <div className="flex flex-wrap justify-center gap-3">
              {isHost && (
                <button type="button" onClick={startRound} className="btn-mint rounded-xl px-6 py-3 text-sm font-black inline-flex items-center gap-2">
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

      {joinModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#151B26]/70 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleGuestJoinSubmit}
            className="w-full max-w-md rounded-3xl border-2 border-[#151B26] bg-white p-6 sm:p-7 shadow-[8px_8px_0px_#0D7C66] space-y-4 animate-pop-in"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-black text-[#151B26]">انضم لغرفة «من برا السالفة؟» 🕵️‍♂️</h2>
              <button type="button" onClick={() => setJoinModalOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="A B C 2 3 4"
              className="w-full rounded-xl border-2 border-[#151B26] bg-[#FAF6EE] px-4 py-2.5 text-center font-mono text-base font-black uppercase"
            />
            <input
              type="text"
              value={joinName}
              onChange={(e) => setJoinName(e.target.value)}
              placeholder="اكتب اسمك هنا"
              className="w-full rounded-xl border-2 border-[#151B26] bg-[#FAF6EE] px-4 py-2.5 text-sm font-bold"
            />
            <button type="submit" className="btn-mint w-full rounded-xl py-3 text-sm font-black">
              دخول الغرفة الآن 🌐
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
