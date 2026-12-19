import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Globe,
  Plus,
  Trash2,
  Send,
  Trophy,
  RotateCcw,
  ArrowRight,
  X,
  CheckCircle2,
  Sparkles,
  Target,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { RoomInviteBanner } from '../components/RoomInviteBanner';
import { SPECTRUM_SCALES, type SpectrumScale } from '../data/newGamesData';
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

type ScalePhase = 'landing' | 'lobby' | 'cluing' | 'guessing' | 'reveal' | 'gameover';

interface ScalePlayer {
  id: string;
  clientId?: string;
  name: string;
  score: number;
  isOnline: boolean;
  publicJwk?: JsonWebKey | null;
}

interface ScalePublicState {
  roomCode: string;
  hostClientId: string;
  phase: ScalePhase;
  roundNumber: number;
  totalRounds: number;
  players: ScalePlayer[];
  guidePlayerId: string | null;
  scale: SpectrumScale | null;
  clueText: string;
  guessedPlayerIds: string[];
  guessesMap: Record<string, number>;
  revealedTarget: number | null;
}

export const SpectrumGamePage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, playTone, showToast } = useApp();

  const [tabClientId] = useState(() => getTabClientId('scale'));
  const [playMode, setPlayMode] = useState<'local' | 'online'>('local');
  const [networkRole, setNetworkRole] = useState<'host' | 'guest'>('host');
  const [roomCode, setRoomCode] = useState(() => generateRoomCode());
  const [activeBroker, setActiveBroker] = useState<BrokerId>('e');
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');

  const [joinModalOpen, setJoinModalOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joinBroker, setJoinBroker] = useState<BrokerId>('e');
  const [joinName, setJoinName] = useState(() => user?.name || '');
  const [guestSynced, setGuestSynced] = useState(false);

  const [phase, setPhase] = useState<ScalePhase>('landing');
  const [players, setPlayers] = useState<ScalePlayer[]>([]);
  const [hostNameInput, setHostNameInput] = useState(() => user?.name || 'المضيف');
  const [newLocalSeatName, setNewLocalSeatName] = useState('');
  const [totalRounds, setTotalRounds] = useState<number>(6);
  const [roundNumber, setRoundNumber] = useState<number>(1);
  const [guideIdx, setGuideIdx] = useState<number>(0);
  const [currentScale, setCurrentScale] = useState<SpectrumScale | null>(null);
  const [targetPercent, setTargetPercent] = useState<number>(50);
  const [clueText, setClueText] = useState('');
  const [clueInput, setClueInput] = useState('');
  const [guessesMap, setGuessesMap] = useState<Record<string, number>>({});
  const [sliderValue, setSliderValue] = useState<number>(50);
  const [localGuessIdx, setLocalGuessIdx] = useState<number>(0);
  const [localGuideCardVisible, setLocalGuideCardVisible] = useState(false);

  const [guestPublic, setGuestPublic] = useState<ScalePublicState | null>(null);
  const [guestSecretTarget, setGuestSecretTarget] = useState<number | null>(null);

  const channelRef = useRef<RoomChannel | null>(null);
  const cryptoCtxRef = useRef<PeerCryptoContext | null>(null);
  const hostStateRef = useRef<any>({});
  const lastGuestRef = useRef<ScalePublicState | null>(null);
  const latestActionsRef = useRef<any>({});

  const isHost = playMode === 'local' || networkRole === 'host';
  const inviteUrl = buildInviteUrl('/games/scale/play', roomCode, activeBroker);

  useEffect(() => {
    createPeerCryptoContext().then((ctx) => {
      cryptoCtxRef.current = ctx;
    });
  }, []);

  useEffect(() => {
    const { room, broker } = getRoomParamsFromLocation(searchParams);
    if (!room) {
      const savedLocal = loadTabState<any>('scale_local_v1');
      if (savedLocal && savedLocal.phase && savedLocal.phase !== 'landing') {
        setPlayMode('local');
        setPhase(savedLocal.phase);
        setPlayers(savedLocal.players || []);
        setTotalRounds(savedLocal.totalRounds || 6);
        setRoundNumber(savedLocal.roundNumber || 1);
        setGuideIdx(savedLocal.guideIdx || 0);
        setCurrentScale(savedLocal.currentScale || null);
        setTargetPercent(savedLocal.targetPercent ?? 50);
        setClueText(savedLocal.clueText || '');
        setGuessesMap(savedLocal.guessesMap || {});
        setLocalGuessIdx(savedLocal.localGuessIdx || 0);
      }
      return;
    }

    const savedHost = loadRoomSession<any>('scale', room, 'host');
    if (savedHost && savedHost.hostClientId === tabClientId) {
      setPlayMode('online');
      setNetworkRole('host');
      setRoomCode(room);
      setActiveBroker(savedHost.broker || broker);
      setPhase(savedHost.phase || 'lobby');
      setPlayers(savedHost.players || []);
      setTotalRounds(savedHost.totalRounds || 6);
      setRoundNumber(savedHost.roundNumber || 1);
      setGuideIdx(savedHost.guideIdx || 0);
      setCurrentScale(savedHost.currentScale || null);
      setTargetPercent(savedHost.targetPercent ?? 50);
      setClueText(savedHost.clueText || '');
      setGuessesMap(savedHost.guessesMap || {});
      return;
    }

    const savedGuest = loadRoomSession<{ name: string; broker?: BrokerId }>('scale', room, 'guest');
    if (savedGuest) {
      const savedView = loadRoomSession<{ guestPublic: ScalePublicState | null; guestSecretTarget: number | null }>(
        'scale',
        room,
        'guest_view' as any
      );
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
        setGuestSecretTarget(savedView.guestSecretTarget ?? null);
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

  const sendSecretTargetToGuide = useCallback(
    async (guidePlayer: ScalePlayer, targetPct: number) => {
      if (!guidePlayer.isOnline || !guidePlayer.clientId || guidePlayer.clientId === tabClientId) return;
      const envelope = await encryptSecretPayload(
        { targetPercent: targetPct },
        cryptoCtxRef.current,
        guidePlayer.publicJwk,
        `${roomCode}_${guidePlayer.clientId}`
      );
      channelRef.current?.send(
        'SCALE_TARGET_PRIVATE',
        { targetClientId: guidePlayer.clientId, envelope },
        'host'
      );
    },
    [roomCode, tabClientId]
  );

  const guidePlayerObj = players[guideIdx % Math.max(1, players.length)] || null;

  const buildPublicState = useCallback((): ScalePublicState => {
    const showSecret = phase === 'reveal' || phase === 'gameover';
    return {
      roomCode,
      hostClientId: tabClientId,
      phase,
      roundNumber,
      totalRounds,
      players,
      guidePlayerId: guidePlayerObj?.id || null,
      scale: currentScale,
      clueText,
      guessedPlayerIds: Object.keys(guessesMap),
      guessesMap: showSecret ? guessesMap : {},
      revealedTarget: showSecret ? targetPercent : null,
    };
  }, [
    roomCode,
    tabClientId,
    phase,
    roundNumber,
    totalRounds,
    players,
    guidePlayerObj,
    currentScale,
    clueText,
    guessesMap,
    targetPercent,
  ]);

  const broadcastState = useCallback(() => {
    if (playMode !== 'online' || networkRole !== 'host') return;
    channelRef.current?.send('SCALE_STATE', buildPublicState(), 'host');
    saveRoomSession('scale', roomCode, 'host', {
      hostClientId: tabClientId,
      broker: activeBroker,
      phase,
      players,
      totalRounds,
      roundNumber,
      guideIdx,
      currentScale,
      targetPercent,
      clueText,
      guessesMap,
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
    guideIdx,
    currentScale,
    targetPercent,
    clueText,
    guessesMap,
  ]);

  useEffect(() => {
    if (playMode === 'online' && networkRole === 'host' && phase !== 'landing') {
      broadcastState();
    }
  }, [playMode, networkRole, phase, broadcastState]);

  useEffect(() => {
    if (playMode === 'local' && phase !== 'landing') {
      saveTabState('scale_local_v1', {
        phase,
        players,
        totalRounds,
        roundNumber,
        guideIdx,
        currentScale,
        targetPercent,
        clueText,
        guessesMap,
        localGuessIdx,
      });
    }
  }, [
    playMode,
    phase,
    players,
    totalRounds,
    roundNumber,
    guideIdx,
    currentScale,
    targetPercent,
    clueText,
    guessesMap,
    localGuessIdx,
  ]);

  const finalizeGuesses = useCallback(
    (curGuesses: Record<string, number>, curTarget: number, curPlayers: ScalePlayer[], gId: string | null) => {
      let anyBullseye = false;
      const scored = curPlayers.map((p) => {
        if (p.id === gId) return p;
        const g = curGuesses[p.id];
        if (g === undefined) return p;
        const diff = Math.abs(g - curTarget);
        let pts = 0;
        if (diff <= 6) {
          pts = 1000;
          anyBullseye = true;
        } else if (diff <= 14) {
          pts = 600;
          anyBullseye = true;
        } else if (diff <= 22) {
          pts = 300;
        }
        return { ...p, score: p.score + pts };
      });
      const finalPlayers = anyBullseye
        ? scored.map((p) => (p.id === gId ? { ...p, score: p.score + 400 } : p))
        : scored;
      setPlayers(finalPlayers);
      setPhase('reveal');
      playTone('win');
    },
    [playTone]
  );

  hostStateRef.current = {
    phase,
    players,
    guidePlayerObj,
    targetPercent,
    guessesMap,
  };

  latestActionsRef.current.broadcastNow = broadcastState;
  latestActionsRef.current.handleHostMessage = (env: { type: string; payload: any; senderId: string }) => {
    const st = hostStateRef.current;
    if (env.type === 'SCALE_JOIN') {
      const { name, publicJwk } = env.payload as { name: string; publicJwk?: JsonWebKey | null };
      const cleanName = (name || 'لاعب').trim().slice(0, 22);
      const cur: ScalePlayer[] = st.players || [];
      const idx = cur.findIndex((p) => p.clientId === env.senderId);
      if (idx >= 0) {
        const updated = [...cur];
        updated[idx] = { ...updated[idx], name: cleanName, isOnline: true, publicJwk: publicJwk ?? updated[idx].publicJwk };
        setPlayers(updated);
        if (st.phase === 'cluing' && st.guidePlayerObj?.id === updated[idx].id) {
          sendSecretTargetToGuide(updated[idx], st.targetPercent);
        }
      } else if (cur.length < 12) {
        setPlayers([
          ...cur,
          { id: `sp-${env.senderId}`, clientId: env.senderId, name: cleanName, score: 0, isOnline: true, publicJwk },
        ]);
        playTone('correct');
        showToast(`🎯 انضم «${cleanName}» لمقياس الطيف!`, 'success');
      }
      return;
    }

    if (env.type === 'SCALE_SYNC_REQ') {
      broadcastState();
      return;
    }

    if (env.type === 'SCALE_SUBMIT_CLUE' && st.phase === 'cluing') {
      const { clue } = env.payload as { clue: string };
      if (!st.guidePlayerObj || st.guidePlayerObj.clientId !== env.senderId || !clue?.trim()) return;
      setClueText(clue.trim());
      setGuessesMap({});
      setPhase('guessing');
      playTone('buzzer');
      return;
    }

    if (env.type === 'SCALE_SUBMIT_GUESS' && st.phase === 'guessing') {
      const { value } = env.payload as { value: number };
      const senderP = (st.players as ScalePlayer[]).find((p) => p.clientId === env.senderId);
      if (!senderP || senderP.id === st.guidePlayerObj?.id) return;
      const clamped = Math.max(0, Math.min(100, Math.round(value)));
      const nextGuesses = { ...st.guessesMap, [senderP.id]: clamped };
      setGuessesMap(nextGuesses);
      playTone('click');
      const guessers = (st.players as ScalePlayer[]).filter((p) => p.isOnline && p.id !== st.guidePlayerObj?.id);
      if (guessers.length > 0 && guessers.every((g) => nextGuesses[g.id] !== undefined)) {
        finalizeGuesses(nextGuesses, st.targetPercent, st.players, st.guidePlayerObj?.id || null);
      }
    }
  };

  const isOnlineActive = playMode === 'online' && phase !== 'landing' && Boolean(roomCode);
  useEffect(() => {
    if (!isOnlineActive) return;
    channelRef.current?.close();
    const ch = connectRoomChannel({
      game: 'scale',
      roomCode,
      role: networkRole,
      clientId: tabClientId,
      preferredBroker: activeBroker,
      onStatus: (st, br) => {
        setConnectionStatus(st);
        setActiveBroker(br);
        if (st === 'connected' && networkRole === 'guest') {
          const saved = loadRoomSession<{ name: string }>('scale', roomCode, 'guest');
          if (saved) ch.send('SCALE_JOIN', { name: saved.name, publicJwk: cryptoCtxRef.current?.publicJwk || null }, 'guest');
          else ch.send('SCALE_SYNC_REQ', {}, 'guest');
        }
        if (st === 'connected' && networkRole === 'host') {
          latestActionsRef.current.broadcastNow?.();
        }
      },
      onMessage: async (env) => {
        if (networkRole === 'host') {
          latestActionsRef.current.handleHostMessage?.(env);
        } else if (env.type === 'SCALE_STATE') {
          const incoming = env.payload as ScalePublicState;
          const prev = lastGuestRef.current;
          lastGuestRef.current = incoming;
          setGuestPublic(incoming);
          setGuestSynced(true);
          if (prev?.phase !== incoming.phase) {
            if (incoming.phase === 'guessing') setSliderValue(50);
            if (incoming.phase === 'cluing') setGuestSecretTarget(null);
            if (incoming.phase === 'reveal') playTone('win');
          }
        } else if (env.type === 'SCALE_TARGET_PRIVATE') {
          const { targetClientId, envelope } = env.payload as {
            targetClientId: string;
            envelope: EncryptedEnvelope;
          };
          if (targetClientId !== tabClientId) return;
          const dec = await decryptSecretPayload<{ targetPercent: number }>(
            envelope,
            cryptoCtxRef.current,
            `${roomCode}_${tabClientId}`
          );
          if (dec && typeof dec.targetPercent === 'number') {
            setGuestSecretTarget(dec.targetPercent);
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
      const saved = loadRoomSession<{ name: string }>('scale', roomCode, 'guest');
      if (saved) chSendJoin(saved.name);
      else channelRef.current?.send('SCALE_SYNC_REQ', {}, 'guest');
    }, 2500);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnlineActive, networkRole, guestSynced, connectionStatus, roomCode]);

  const chSendJoin = (name: string) => {
    channelRef.current?.send('SCALE_JOIN', { name, publicJwk: cryptoCtxRef.current?.publicJwk || null }, 'guest');
  };

  useEffect(() => {
    if (!isOnlineActive || networkRole !== 'guest' || !guestPublic) return;
    saveRoomSession('scale', roomCode, 'guest_view' as any, { guestPublic, guestSecretTarget });
  }, [isOnlineActive, networkRole, roomCode, guestPublic, guestSecretTarget]);

  const handleHostCreateOnline = () => {
    playTone('click');
    clearTabState('scale_local_v1');
    const code = generateRoomCode();
    const hName = (hostNameInput || user?.name || 'المضيف').trim();
    const initPlayers: ScalePlayer[] = [
      { id: `host-${tabClientId}`, clientId: tabClientId, name: hName, score: 0, isOnline: true },
    ];
    saveRoomSession('scale', code, 'host', { hostClientId: tabClientId, broker: 'e', phase: 'lobby', players: initPlayers });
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
    clearTabState('scale_local_v1');
    saveRoomSession('scale', cleanCode, 'guest', { name: cleanName, broker: joinBroker });
    setPlayMode('online');
    setNetworkRole('guest');
    setRoomCode(cleanCode);
    setActiveBroker(joinBroker);
    setGuestPublic(null);
    setGuestSecretTarget(null);
    setGuestSynced(false);
    setJoinModalOpen(false);
    setPhase('lobby');
    setSearchParams(joinBroker !== 'e' ? { room: cleanCode, b: joinBroker } : { room: cleanCode });
  };

  const handleLeaveRoom = () => {
    playTone('click');
    channelRef.current?.close();
    clearRoomSession('scale', roomCode);
    clearRoomSession('scale', roomCode, 'guest_view' as any);
    clearTabState('scale_local_v1');
    setGuestPublic(null);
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
      { id: `sloc-${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, name: clean, score: 0, isOnline: false },
    ]);
    setNewLocalSeatName('');
  };

  const startScaleRound = async (nextRound: number, nextGuideIdx: number) => {
    if (players.length < 2) {
      showToast('تحتاج لاعبين اثنين على الأقل لبدء مقياس الطيف!', 'warning');
      return;
    }
    const chosenScale = SPECTRUM_SCALES[Math.floor(Math.random() * SPECTRUM_SCALES.length)];
    const chosenTarget = Math.floor(Math.random() * 83) + 9; // 9%..91%
    const gIdx = nextGuideIdx % players.length;
    const chosenGuide = players[gIdx];

    setRoundNumber(nextRound);
    setGuideIdx(gIdx);
    setCurrentScale(chosenScale);
    setTargetPercent(chosenTarget);
    setClueText('');
    setClueInput('');
    setGuessesMap({});
    setLocalGuessIdx(0);
    setLocalGuideCardVisible(false);
    setPhase('cluing');
    playTone('buzzer');

    if (playMode === 'online' && chosenGuide) {
      await sendSecretTargetToGuide(chosenGuide, chosenTarget);
    }
  };

  const viewPhase: ScalePhase =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.phase : phase;
  const viewPlayers: ScalePlayer[] =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.players : players;
  const viewRound =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.roundNumber : roundNumber;
  const viewTotal =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.totalRounds : totalRounds;
  const viewGuideId =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.guidePlayerId : guidePlayerObj?.id || null;
  const viewGuide = viewPlayers.find((p) => p.id === viewGuideId) || null;
  const viewScale =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.scale : currentScale;
  const viewClue =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.clueText : clueText;
  const viewGuessedIds =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.guessedPlayerIds : Object.keys(guessesMap);
  const viewGuessesMap =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.guessesMap : guessesMap;
  const viewRevealedTarget =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.revealedTarget : targetPercent;

  const myPlayer = viewPlayers.find((p) => p.clientId === tabClientId) || null;
  const iAmGuide = playMode === 'local' || (myPlayer !== null && myPlayer.id === viewGuideId);
  const myVisibleSecretTarget =
    playMode === 'online' && networkRole === 'guest' ? guestSecretTarget : targetPercent;

  const nonGuidePlayers = viewPlayers.filter((p) => p.id !== viewGuideId);
  const activeLocalGuesser = playMode === 'local' ? nonGuidePlayers[localGuessIdx] || null : null;

  const submitClue = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = clueInput.trim();
    if (!clean) return;
    setClueInput('');
    playTone('correct');
    if (playMode === 'local' || networkRole === 'host') {
      setClueText(clean);
      setGuessesMap({});
      setLocalGuessIdx(0);
      setPhase('guessing');
    } else {
      channelRef.current?.send('SCALE_SUBMIT_CLUE', { clue: clean }, 'guest');
    }
  };

  const submitGuess = () => {
    if (playMode === 'local') {
      if (!activeLocalGuesser) return;
      const nextG = { ...guessesMap, [activeLocalGuesser.id]: sliderValue };
      setGuessesMap(nextG);
      playTone('click');
      if (localGuessIdx + 1 < nonGuidePlayers.length) {
        setLocalGuessIdx(localGuessIdx + 1);
        setSliderValue(50);
      } else {
        finalizeGuesses(nextG, targetPercent, players, guidePlayerObj?.id || null);
      }
      return;
    }

    if (networkRole === 'host') {
      if (!myPlayer) return;
      const nextG = { ...guessesMap, [myPlayer.id]: sliderValue };
      setGuessesMap(nextG);
      playTone('click');
      const onlineGuessers = players.filter((p) => p.isOnline && p.id !== guidePlayerObj?.id);
      if (onlineGuessers.every((g) => nextG[g.id] !== undefined)) {
        finalizeGuesses(nextG, targetPercent, players, guidePlayerObj?.id || null);
      }
    } else {
      channelRef.current?.send('SCALE_SUBMIT_GUESS', { value: sliderValue }, 'guest');
      playTone('click');
    }
  };

  const sortedLeaderboard = [...viewPlayers].sort((a, b) => b.score - a.score);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar variant="game" />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 py-8">
        {playMode === 'online' && viewPhase !== 'landing' && (
          <RoomInviteBanner
            roomCode={roomCode}
            inviteUrl={inviteUrl}
            gameTitle="مقياس الطيف 🎯"
            status={connectionStatus}
            role={networkRole}
            onlineCount={Math.max(1, viewPlayers.filter((p) => p.isOnline).length)}
            compact={viewPhase !== 'lobby'}
            onSyncRequest={() => channelRef.current?.send('SCALE_SYNC_REQ', {}, 'guest')}
            onCopySuccess={(msg) => showToast(msg, 'success')}
          />
        )}

        {playMode === 'online' && networkRole === 'guest' && !guestSynced && (
          <div className="mb-6 rounded-3xl poster-card p-8 text-center animate-pop-in">
            <Globe className="h-10 w-10 text-[#5B21B6] animate-spin mx-auto" />
            <h2 className="mt-3 font-display text-2xl font-black text-[#151B26]">
              جاري الاتصال بغرفة مقياس الطيف ({roomCode})...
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
              <span className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#151B26] bg-[#C4B5FD] px-3.5 py-1 text-xs font-black text-[#151B26]">
                <Target className="h-3.5 w-3.5" />
                لعبة قراءة أفكار وتلميح · ٢–١٢ لاعباً · بدون هوست منفصل
              </span>
              <h1 className="mt-3 font-display text-4xl sm:text-5xl font-black text-[#151B26]">
                مقياس الطيف 🎯
              </h1>
              <p className="mt-2.5 text-sm sm:text-base font-medium text-slate-600">
                الدليل يرى نسبة سرية بين طرفين متضادين (مثلاً بارد ❄️ ↔ نار 🔥) ويعطي تلميحاً يصفها بدقة، وعلى أصدقائه ضبط المؤشر على جوالاتهم لإصابة الهدف!
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="rounded-3xl poster-card p-6 border-2 border-[#151B26] shadow-[6px_6px_0px_#5B21B6] flex flex-col justify-between">
                <div>
                  <h2 className="font-display text-2xl font-black text-[#151B26]">غرفة أونلاين 🌐</h2>
                  <p className="mt-1.5 text-xs font-semibold text-slate-600">
                    ارسل الرمز أو الرابط لصديقك (حتى لشخصين فقط!) وتناوبوا دور الدليل وتخمين المؤشر.
                  </p>
                  <input
                    type="text"
                    value={hostNameInput}
                    onChange={(e) => setHostNameInput(e.target.value)}
                    placeholder="اسمك..."
                    className="mt-3 w-full rounded-xl border-2 border-[#151B26] bg-[#FAF6EE] px-3 py-2 text-xs font-bold"
                  />
                </div>
                <button type="button" onClick={handleHostCreateOnline} className="btn-lavender mt-5 w-full rounded-xl py-3 text-sm font-black">
                  إنشاء غرفة أونلاين 🌐
                </button>
              </div>

              <div className="rounded-3xl poster-card p-6 border-2 border-[#151B26] shadow-[6px_6px_0px_#0D7C66] flex flex-col justify-between">
                <div>
                  <h2 className="font-display text-2xl font-black text-[#151B26]">انضم برمز 🔑</h2>
                  <p className="mt-1.5 text-xs font-semibold text-slate-600">
                    معك رمز من ٦ حروف؟ ادخل فوراً من متصفحك.
                  </p>
                </div>
                <button type="button" onClick={() => setJoinModalOpen(true)} className="btn-mint mt-5 w-full rounded-xl py-3 text-sm font-black">
                  انضم برمز المضيف 🔑
                </button>
              </div>

              <div className="rounded-3xl poster-card p-6 border-2 border-[#151B26] shadow-[6px_6px_0px_#D6452D] flex flex-col justify-between">
                <div>
                  <h2 className="font-display text-2xl font-black text-[#151B26]">لعب محلي 📱</h2>
                  <p className="mt-1.5 text-xs font-semibold text-slate-600">
                    العبوا على جهاز واحد في المجلس مع تبديل الدور بين الأصدقاء.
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
          <div className="rounded-3xl poster-card p-6 sm:p-8 space-y-5 animate-pop-in">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#151B26]/10 pb-4">
              <div>
                <h1 className="font-display text-2xl font-black text-[#151B26]">
                  غرفة مقياس الطيف ({viewPlayers.length} / ١٢)
                </h1>
                <p className="text-xs font-bold text-slate-500 mt-1">مطلوب لاعبان على الأقل للانطلاق</p>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={handleLeaveRoom} className="btn-ghost-arena rounded-xl px-4 py-2 text-xs font-black text-rose-700">خروج</button>
                {isHost && (
                  <button type="button" onClick={() => startScaleRound(1, 0)} className="btn-lavender rounded-xl px-5 py-2.5 text-xs sm:text-sm font-black inline-flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4" />
                    ابدأ الجولة الأولى 🎯
                  </button>
                )}
              </div>
            </div>

            {isHost && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <form onSubmit={addLocalSeat} className="rounded-2xl border-2 border-[#151B26] bg-[#FAF6EE] p-4 space-y-2.5">
                  <div className="text-xs font-black text-[#151B26]">إضافة لاعب محلي</div>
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
                <div className="rounded-2xl border-2 border-[#151B26] bg-[#FAF6EE] p-4 space-y-2.5">
                  <div className="text-xs font-black text-[#151B26]">عدد الجولات</div>
                  <div className="flex gap-2">
                    {[4, 6, 8, 10].map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setTotalRounds(r)}
                        className={`flex-1 rounded-xl border-2 border-[#151B26] py-2 text-xs font-black ${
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

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {viewPlayers.map((p) => (
                <div key={p.id} className="rounded-2xl border-2 border-[#151B26] bg-white p-3 text-center relative">
                  {isHost && p.clientId !== tabClientId && (
                    <button type="button" onClick={() => setPlayers((prev) => prev.filter((x) => x.id !== p.id))} className="absolute top-2 left-2 text-rose-600">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <div className="font-display text-sm font-black text-[#151B26]">{p.name}</div>
                  <div className="text-[11px] font-bold text-[#5B21B6]">{p.score} نقطة</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* CLUING PHASE */}
        {viewPhase === 'cluing' && viewScale && (
          <div className="space-y-6 animate-pop-in">
            <div className="rounded-3xl border-2 border-[#151B26] bg-[#1B162A] p-6 sm:p-8 text-white space-y-5 shadow-[8px_8px_0px_#5B21B6]">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-black">
                <span className="rounded-lg bg-[#C4B5FD] text-[#151B26] px-3 py-1">
                  الجولة {viewRound} من {viewTotal}
                </span>
                <span className="text-[#C4EFE0]">الدليل الآن: «{viewGuide?.name}» 🎯</span>
              </div>

              <div className="grid grid-cols-2 gap-4 items-center text-center pt-2">
                <div className="rounded-2xl border-2 border-[#0E0B17] bg-[#0D7C66] p-4 font-display text-lg sm:text-2xl font-black">
                  {viewScale.leftPole}
                </div>
                <div className="rounded-2xl border-2 border-[#0E0B17] bg-[#D6452D] p-4 font-display text-lg sm:text-2xl font-black">
                  {viewScale.rightPole}
                </div>
              </div>
            </div>

            {iAmGuide ? (
              <div className="rounded-3xl poster-card p-6 sm:p-8 space-y-4">
                {playMode === 'local' && !localGuideCardVisible ? (
                  <div className="text-center space-y-3">
                    <div className="font-display text-xl font-black text-[#151B26]">
                      الدور للدليل «{viewGuide?.name}» — أبعد البقية عن الشاشة!
                    </div>
                    <button type="button" onClick={() => setLocalGuideCardVisible(true)} className="btn-lavender rounded-xl px-6 py-3 text-sm font-black">
                      كشف الهدف السري للدليل 👁️
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="rounded-2xl border-2 border-[#151B26] bg-[#FAF6EE] p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-[#5B21B6]">نقطة الهدف السرية لك وحدك:</span>
                        <span className="rounded-xl bg-[#D6452D] px-3 py-1 font-display text-lg font-black text-white">
                          {myVisibleSecretTarget ?? 50}%
                        </span>
                      </div>
                      <div className="relative h-6 rounded-full border-2 border-[#151B26] bg-gradient-to-r from-[#0D7C66] via-[#F4C95D] to-[#D6452D]">
                        <div
                          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-8 w-3 rounded-full border-2 border-[#151B26] bg-white shadow"
                          style={{ left: `${myVisibleSecretTarget ?? 50}%` }}
                        />
                      </div>
                      <p className="text-[11px] font-bold text-slate-500">مثال للتوضيح: {viewScale.exampleHint}</p>
                    </div>

                    <form onSubmit={submitClue} className="flex flex-col sm:flex-row gap-3">
                      <input
                        type="text"
                        value={clueInput}
                        onChange={(e) => setClueInput(e.target.value)}
                        placeholder="اكتب تلميحاً يعبر بدقة عن هذا المكان..."
                        className="flex-1 rounded-xl border-2 border-[#151B26] bg-white px-4 py-3 text-sm font-bold"
                      />
                      <button type="submit" className="btn-lavender rounded-xl px-6 py-3 text-sm font-black inline-flex items-center justify-center gap-2">
                        <Send className="h-4 w-4" />
                        أرسل التلميح للجميع
                      </button>
                    </form>
                  </>
                )}
              </div>
            ) : (
              <div className="rounded-3xl poster-card p-8 text-center space-y-2">
                <div className="font-display text-xl font-black text-[#151B26]">
                  بانتظار الدليل «{viewGuide?.name}» ليرى النسبة السرية ويكتب تلميحه... ⏳
                </div>
              </div>
            )}
          </div>
        )}

        {/* GUESSING PHASE */}
        {viewPhase === 'guessing' && viewScale && (
          <div className="space-y-6 animate-pop-in">
            <div className="rounded-3xl border-2 border-[#151B26] bg-[#1B162A] p-6 sm:p-8 text-white text-center space-y-4">
              <div className="text-xs font-black text-[#C4EFE0]">تلميح الدليل «{viewGuide?.name}» هو:</div>
              <div className="inline-block rounded-2xl border-2 border-[#F4C95D] bg-white/10 px-6 py-3 font-display text-2xl sm:text-3xl font-black text-[#F4C95D]">
                «{viewClue}»
              </div>
              <div className="grid grid-cols-2 gap-4 pt-2">
                <div className="rounded-xl bg-[#0D7C66] p-3 text-sm font-black">0% · {viewScale.leftPole}</div>
                <div className="rounded-xl bg-[#D6452D] p-3 text-sm font-black">100% · {viewScale.rightPole}</div>
              </div>
            </div>

            {playMode === 'online' && (iAmGuide || (myPlayer && viewGuessedIds.includes(myPlayer.id))) ? (
              <div className="rounded-3xl poster-card p-8 text-center space-y-3">
                <CheckCircle2 className="h-10 w-10 text-[#0D7C66] mx-auto" />
                <div className="font-display text-xl font-black text-[#151B26]">
                  {iAmGuide ? 'أنت الدليل — شاهد أصدقاءك وهم يخمّنون موقع تلميحك!' : 'تم تثبيت تخمينك على الطيف!'}
                </div>
                <p className="text-xs font-bold text-slate-500">
                  خمّنوا: {viewGuessedIds.length} / {Math.max(1, viewPlayers.length - 1)}
                </p>
                {isHost && (
                  <button
                    type="button"
                    onClick={() => finalizeGuesses(guessesMap, targetPercent, players, guidePlayerObj?.id || null)}
                    className="btn-coral rounded-xl px-5 py-2.5 text-xs font-black"
                  >
                    كشف الهدف الحقيقي الآن 🎯
                  </button>
                )}
              </div>
            ) : (
              <div className="rounded-3xl poster-card p-6 sm:p-8 space-y-5">
                {playMode === 'local' && activeLocalGuesser && (
                  <div className="text-center font-display text-lg font-black text-[#5B21B6]">
                    دور «{activeLocalGuesser.name}» لتحريك المؤشر:
                  </div>
                )}
                <div className="space-y-2" dir="ltr">
                  <div className="flex justify-between text-xs font-black text-[#151B26]">
                    <span>0%</span>
                    <span className="rounded-lg bg-[#5B21B6] px-3 py-0.5 text-sm text-white">{sliderValue}%</span>
                    <span>100%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={sliderValue}
                    onChange={(e) => setSliderValue(Number(e.target.value))}
                    className="w-full h-4 accent-[#5B21B6] cursor-pointer"
                  />
                </div>
                <button type="button" onClick={submitGuess} className="btn-mint w-full rounded-xl py-3.5 text-sm font-black">
                  تثبيت اختياري ({sliderValue}%) 🎯
                </button>
              </div>
            )}
          </div>
        )}

        {/* REVEAL PHASE */}
        {viewPhase === 'reveal' && viewScale && (
          <div className="space-y-6 animate-pop-in">
            <div className="rounded-3xl poster-card p-6 sm:p-8 space-y-5">
              <div className="text-center">
                <div className="text-xs font-black text-[#5B21B6]">النسبة الحقيقية للهدف كانت</div>
                <div className="font-display text-4xl font-black text-[#D6452D] mt-1">{viewRevealedTarget}%</div>
              </div>

              <div className="relative h-8 rounded-full border-2 border-[#151B26] bg-gradient-to-r from-[#0D7C66] via-[#F4C95D] to-[#D6452D]" dir="ltr">
                <div
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-10 w-4 rounded-full border-2 border-[#151B26] bg-white shadow-lg z-20"
                  style={{ left: `${viewRevealedTarget}%` }}
                  title="الهدف الحقيقي"
                />
                {Object.entries(viewGuessesMap).map(([pid, gVal]) => (
                  <div
                    key={pid}
                    className="absolute -bottom-3 -translate-x-1/2 h-5 w-5 rounded-full border-2 border-white bg-[#5B21B6] z-10"
                    style={{ left: `${gVal}%` }}
                    title={`${viewPlayers.find((p) => p.id === pid)?.name}: ${gVal}%`}
                  />
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4">
                {viewPlayers.map((p) => {
                  const g = viewGuessesMap[p.id];
                  const diff = g !== undefined && viewRevealedTarget !== null ? Math.abs(g - viewRevealedTarget) : null;
                  return (
                    <div key={p.id} className="rounded-xl border-2 border-[#151B26] bg-[#FAF6EE] p-3 flex items-center justify-between text-xs font-black text-[#151B26]">
                      <div>
                        <span>{p.name}</span>
                        {p.id === viewGuideId ? (
                          <span className="mr-1.5 text-[#5B21B6]">(الدليل 🎯)</span>
                        ) : g !== undefined ? (
                          <span className="mr-1.5 text-slate-600">خمّن {g}% (فرق {diff}%)</span>
                        ) : null}
                      </div>
                      <span className="rounded-lg bg-[#0D7C66] px-2.5 py-0.5 text-white">{p.score}</span>
                    </div>
                  );
                })}
              </div>

              {isHost && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (roundNumber >= totalRounds) {
                        setPhase('gameover');
                        playTone('win');
                      } else {
                        startScaleRound(roundNumber + 1, guideIdx + 1);
                      }
                    }}
                    className="btn-lavender rounded-xl px-6 py-3 text-sm font-black"
                  >
                    {roundNumber >= totalRounds ? 'إعلان الفائز 🏆' : 'الجولة التالية (تبديل الدليل) ←'}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* GAMEOVER */}
        {viewPhase === 'gameover' && (
          <div className="rounded-3xl poster-card p-8 text-center space-y-5 animate-pop-in">
            <Trophy className="h-14 w-14 text-amber-500 mx-auto" />
            <h1 className="font-display text-3xl font-black text-[#151B26]">
              🏆 أستاذ قراءة الأفكار: {sortedLeaderboard[0]?.name} ({sortedLeaderboard[0]?.score} نقطة!)
            </h1>
            <div className="flex flex-wrap justify-center gap-3">
              {isHost && (
                <button
                  type="button"
                  onClick={() => {
                    setPlayers((prev) => prev.map((p) => ({ ...p, score: 0 })));
                    startScaleRound(1, 0);
                  }}
                  className="btn-lavender rounded-xl px-6 py-3 text-sm font-black inline-flex items-center gap-2"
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

      {joinModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#151B26]/70 p-4 backdrop-blur-sm">
          <form onSubmit={handleGuestJoinSubmit} className="w-full max-w-md rounded-3xl border-2 border-[#151B26] bg-white p-6 space-y-4 animate-pop-in">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-black text-[#151B26]">انضم لمقياس الطيف 🎯</h2>
              <button type="button" onClick={() => setJoinModalOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <input type="text" value={joinCode} onChange={(e) => setJoinCode(e.target.value)} placeholder="A B C 2 3 4" className="w-full rounded-xl border-2 border-[#151B26] bg-[#FAF6EE] px-4 py-2.5 text-center font-mono text-base font-black uppercase" />
            <input type="text" value={joinName} onChange={(e) => setJoinName(e.target.value)} placeholder="اكتب اسمك هنا" className="w-full rounded-xl border-2 border-[#151B26] bg-[#FAF6EE] px-4 py-2.5 text-sm font-bold" />
            <button type="submit" className="btn-lavender w-full rounded-xl py-3 text-sm font-black">دخول الغرفة 🌐</button>
          </form>
        </div>
      )}
    </div>
  );
};
