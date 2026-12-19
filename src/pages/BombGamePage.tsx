import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Flame,
  Globe,
  Heart,
  RefreshCw,
  Shuffle,
  Send,
  Plus,
  Trash2,
  Trophy,
  RotateCcw,
  ArrowRight,
  X,
  Bomb,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { RoomInviteBanner } from '../components/RoomInviteBanner';
import { BOMB_CHALLENGES, type BombChallenge } from '../data/newGamesData';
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

type BombPhase = 'landing' | 'lobby' | 'playing' | 'boom' | 'gameover';

interface BombPlayer {
  id: string;
  clientId?: string;
  name: string;
  hearts: number;
  isOnline: boolean;
  reverseLeft: number;
  swapLeft: number;
}

interface BombWordEntry {
  id: string;
  playerName: string;
  word: string;
}

interface BombPublicState {
  roomCode: string;
  hostClientId: string;
  phase: BombPhase;
  players: BombPlayer[];
  holderPlayerId: string | null;
  direction: 1 | -1;
  tensionLevel: 'calm' | 'warm' | 'critical';
  currentChallenge: BombChallenge | null;
  wordChain: BombWordEntry[];
  lastVictimName: string;
  winnerName: string;
}

export const BombGamePage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, playTone, showToast } = useApp();

  const [tabClientId] = useState(() => getTabClientId('bomb'));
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

  // Authoritative state
  const [phase, setPhase] = useState<BombPhase>('landing');
  const [players, setPlayers] = useState<BombPlayer[]>([]);
  const [hostNameInput, setHostNameInput] = useState(() => user?.name || 'المضيف');
  const [newLocalSeatName, setNewLocalSeatName] = useState('');
  const [startingHearts, setStartingHearts] = useState<number>(3);
  const [speedMode, setSpeedMode] = useState<'fast' | 'balanced' | 'relaxed'>('balanced');

  const [holderPlayerId, setHolderPlayerId] = useState<string | null>(null);
  const [direction, setDirection] = useState<1 | -1>(1);
  // Secret fuse ticks ONLY on Host/local clock; Guests receive qualitative `tensionLevel` so explosion stays suspenseful!
  const [fuseRemainingSec, setFuseRemainingSec] = useState<number>(18);
  const [fuseTotalSec, setFuseTotalSec] = useState<number>(18);
  const [currentChallenge, setCurrentChallenge] = useState<BombChallenge | null>(null);
  const [wordChain, setWordChain] = useState<BombWordEntry[]>([]);
  const [wordInput, setWordInput] = useState('');
  const [lastVictimName, setLastVictimName] = useState('');
  const [winnerName, setWinnerName] = useState('');

  const [guestPublic, setGuestPublic] = useState<BombPublicState | null>(null);

  const channelRef = useRef<RoomChannel | null>(null);
  const hostStateRef = useRef<any>({});
  const lastGuestRef = useRef<BombPublicState | null>(null);
  const latestActionsRef = useRef<any>({});

  const isHost = playMode === 'local' || networkRole === 'host';
  const inviteUrl = buildInviteUrl('/games/bomb/play', roomCode, activeBroker);

  const computeTension = (rem: number, tot: number): 'calm' | 'warm' | 'critical' => {
    const ratio = tot > 0 ? rem / tot : 0;
    if (ratio <= 0.3 || rem <= 5) return 'critical';
    if (ratio <= 0.6) return 'warm';
    return 'calm';
  };

  useEffect(() => {
    const { room, broker } = getRoomParamsFromLocation(searchParams);
    if (!room) {
      const savedLocal = loadTabState<any>('bomb_local_v1');
      if (savedLocal && savedLocal.phase && savedLocal.phase !== 'landing') {
        setPlayMode('local');
        setPhase(savedLocal.phase);
        setPlayers(savedLocal.players || []);
        setStartingHearts(savedLocal.startingHearts || 3);
        setSpeedMode(savedLocal.speedMode || 'balanced');
        setHolderPlayerId(savedLocal.holderPlayerId || null);
        setDirection(savedLocal.direction || 1);
        setFuseRemainingSec(savedLocal.fuseRemainingSec ?? 18);
        setFuseTotalSec(savedLocal.fuseTotalSec ?? 18);
        setCurrentChallenge(savedLocal.currentChallenge || null);
        setWordChain(savedLocal.wordChain || []);
        setLastVictimName(savedLocal.lastVictimName || '');
        setWinnerName(savedLocal.winnerName || '');
      }
      return;
    }

    const savedHost = loadRoomSession<any>('bomb', room, 'host');
    if (savedHost && savedHost.hostClientId === tabClientId) {
      setPlayMode('online');
      setNetworkRole('host');
      setRoomCode(room);
      setActiveBroker(savedHost.broker || broker);
      setPhase(savedHost.phase || 'lobby');
      setPlayers(savedHost.players || []);
      setStartingHearts(savedHost.startingHearts || 3);
      setSpeedMode(savedHost.speedMode || 'balanced');
      setHolderPlayerId(savedHost.holderPlayerId || null);
      setDirection(savedHost.direction || 1);
      setFuseRemainingSec(savedHost.fuseRemainingSec ?? 18);
      setFuseTotalSec(savedHost.fuseTotalSec ?? 18);
      setCurrentChallenge(savedHost.currentChallenge || null);
      setWordChain(savedHost.wordChain || []);
      setLastVictimName(savedHost.lastVictimName || '');
      setWinnerName(savedHost.winnerName || '');
      return;
    }

    const savedGuest = loadRoomSession<{ name: string; broker?: BrokerId }>('bomb', room, 'guest');
    if (savedGuest) {
      const savedView = loadRoomSession<BombPublicState>('bomb', room, 'guest_view' as any);
      setPlayMode('online');
      setNetworkRole('guest');
      setRoomCode(room);
      setActiveBroker(savedGuest.broker || broker);
      setJoinCode(room);
      setJoinName(savedGuest.name);
      setPhase('lobby');
      if (savedView) {
        lastGuestRef.current = savedView;
        setGuestPublic(savedView);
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

  const buildPublicState = useCallback((): BombPublicState => {
    return {
      roomCode,
      hostClientId: tabClientId,
      phase,
      players,
      holderPlayerId,
      direction,
      tensionLevel: computeTension(fuseRemainingSec, fuseTotalSec),
      currentChallenge,
      wordChain: wordChain.slice(-12),
      lastVictimName,
      winnerName,
    };
  }, [
    roomCode,
    tabClientId,
    phase,
    players,
    holderPlayerId,
    direction,
    fuseRemainingSec,
    fuseTotalSec,
    currentChallenge,
    wordChain,
    lastVictimName,
    winnerName,
  ]);

  const broadcastState = useCallback(() => {
    if (playMode !== 'online' || networkRole !== 'host') return;
    channelRef.current?.send('BOMB_STATE', buildPublicState(), 'host');
    saveRoomSession('bomb', roomCode, 'host', {
      hostClientId: tabClientId,
      broker: activeBroker,
      phase,
      players,
      startingHearts,
      speedMode,
      holderPlayerId,
      direction,
      fuseRemainingSec,
      fuseTotalSec,
      currentChallenge,
      wordChain,
      lastVictimName,
      winnerName,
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
    startingHearts,
    speedMode,
    holderPlayerId,
    direction,
    fuseRemainingSec,
    fuseTotalSec,
    currentChallenge,
    wordChain,
    lastVictimName,
    winnerName,
  ]);

  useEffect(() => {
    if (playMode === 'online' && networkRole === 'host' && phase !== 'landing') {
      broadcastState();
    }
  }, [playMode, networkRole, phase, broadcastState]);

  useEffect(() => {
    if (playMode === 'local' && phase !== 'landing') {
      saveTabState('bomb_local_v1', {
        phase,
        players,
        startingHearts,
        speedMode,
        holderPlayerId,
        direction,
        fuseRemainingSec,
        fuseTotalSec,
        currentChallenge,
        wordChain,
        lastVictimName,
        winnerName,
      });
    }
  }, [
    playMode,
    phase,
    players,
    startingHearts,
    speedMode,
    holderPlayerId,
    direction,
    fuseRemainingSec,
    fuseTotalSec,
    currentChallenge,
    wordChain,
    lastVictimName,
    winnerName,
  ]);

  // Countdown tick on Host / Local
  useEffect(() => {
    if (!isHost || phase !== 'playing') return;
    if (fuseRemainingSec <= 0) {
      // BOOM! Holder loses 1 heart
      playTone('wrong');
      const victim = players.find((p) => p.id === holderPlayerId);
      const nextPlayers = players.map((p) =>
        p.id === holderPlayerId ? { ...p, hearts: Math.max(0, p.hearts - 1) } : p
      );
      setPlayers(nextPlayers);
      setLastVictimName(victim?.name || 'أحد اللاعبين');
      const alive = nextPlayers.filter((p) => p.hearts > 0);
      if (alive.length <= 1) {
        setWinnerName(alive[0]?.name || victim?.name || '');
        setPhase('gameover');
        playTone('win');
      } else {
        setPhase('boom');
      }
      return;
    }

    const t = setTimeout(() => {
      if (computeTension(fuseRemainingSec, fuseTotalSec) === 'critical') playTone('tick');
      setFuseRemainingSec((s) => s - 1);
    }, 1000);
    return () => clearTimeout(t);
  }, [isHost, phase, fuseRemainingSec, fuseTotalSec, players, holderPlayerId, playTone]);

  // Helper: advance bomb to next alive player
  const passBombToNext = useCallback(
    (curPlayers: BombPlayer[], curHolderId: string | null, dir: 1 | -1, acceptedWord: string, speakerName: string) => {
      const alive = curPlayers.filter((p) => p.hearts > 0);
      if (alive.length === 0) return;
      const curAliveIdx = alive.findIndex((p) => p.id === curHolderId);
      const nextIdx =
        curAliveIdx < 0 ? 0 : (curAliveIdx + dir + alive.length) % alive.length;
      const nextPlayer = alive[nextIdx];
      setHolderPlayerId(nextPlayer.id);
      if (acceptedWord) {
        setWordChain((prev) => [
          ...prev,
          { id: `w-${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, playerName: speakerName, word: acceptedWord },
        ]);
      }
      playTone('correct');
    },
    [playTone]
  );

  hostStateRef.current = {
    phase,
    players,
    holderPlayerId,
    direction,
    wordChain,
    startingHearts,
  };

  latestActionsRef.current.broadcastNow = broadcastState;
  latestActionsRef.current.handleHostMessage = (env: { type: string; payload: any; senderId: string }) => {
    const st = hostStateRef.current;
    if (env.type === 'BOMB_JOIN') {
      const { name } = env.payload as { name: string };
      const cleanName = (name || 'لاعب').trim().slice(0, 22);
      const cur: BombPlayer[] = st.players || [];
      const idx = cur.findIndex((p) => p.clientId === env.senderId);
      if (idx >= 0) {
        const next = [...cur];
        next[idx] = { ...next[idx], name: cleanName, isOnline: true };
        setPlayers(next);
      } else if (cur.length < 12) {
        setPlayers([
          ...cur,
          {
            id: `bp-${env.senderId}`,
            clientId: env.senderId,
            name: cleanName,
            hearts: st.startingHearts || 3,
            isOnline: true,
            reverseLeft: 1,
            swapLeft: 1,
          },
        ]);
        playTone('correct');
        showToast(`💣 انضم «${cleanName}» لسباق القنبلة!`, 'success');
      }
      return;
    }

    if (env.type === 'BOMB_SYNC_REQ') {
      broadcastState();
      return;
    }

    if (env.type === 'BOMB_PASS' && st.phase === 'playing') {
      const { word } = env.payload as { word: string };
      const senderP = (st.players as BombPlayer[]).find((p) => p.clientId === env.senderId);
      if (!senderP || senderP.id !== st.holderPlayerId) return;
      const cleanW = (word || '').trim();
      if (cleanW.length < 2) return;
      const dup = (st.wordChain as BombWordEntry[]).some(
        (w) => w.word.toLowerCase() === cleanW.toLowerCase()
      );
      if (dup) {
        return;
      }
      passBombToNext(st.players, st.holderPlayerId, st.direction, cleanW, senderP.name);
      return;
    }

    if (env.type === 'BOMB_CHALLENGE_RETURN' && st.phase === 'playing') {
      // Allow opponents to flag suspicious/duplicate/invalid last word, returning bomb to previous speaker
      const curChain: BombWordEntry[] = st.wordChain || [];
      if (curChain.length === 0) return;
      const lastEntry = curChain[curChain.length - 1];
      const culprit = (st.players as BombPlayer[]).find((p) => p.name === lastEntry.playerName && p.hearts > 0);
      if (!culprit || culprit.id === st.holderPlayerId) return;
      setHolderPlayerId(culprit.id);
      setWordChain(curChain.slice(0, -1));
      playTone('wrong');
      showToast(`❌ تم الاعتراض على «${lastEntry.word}» — رجعت القنبلة لـ «${culprit.name}»!`, 'warning');
      return;
    }

    if (env.type === 'BOMB_POWER' && st.phase === 'playing') {
      const { power } = env.payload as { power: 'reverse' | 'swap' };
      const senderP = (st.players as BombPlayer[]).find((p) => p.clientId === env.senderId);
      if (!senderP || senderP.id !== st.holderPlayerId) return;
      if (power === 'reverse' && senderP.reverseLeft > 0) {
        const nextDir: 1 | -1 = st.direction === 1 ? -1 : 1;
        setDirection(nextDir);
        const nextPlayers = (st.players as BombPlayer[]).map((p) =>
          p.id === senderP.id ? { ...p, reverseLeft: p.reverseLeft - 1 } : p
        );
        setPlayers(nextPlayers);
        passBombToNext(nextPlayers, st.holderPlayerId, nextDir, '🔄 عكس الاتجاه!', senderP.name);
      } else if (power === 'swap' && senderP.swapLeft > 0) {
        setPlayers((prev) =>
          prev.map((p) => (p.id === senderP.id ? { ...p, swapLeft: p.swapLeft - 1 } : p))
        );
        const nextCh = BOMB_CHALLENGES[Math.floor(Math.random() * BOMB_CHALLENGES.length)];
        setCurrentChallenge(nextCh);
        playTone('buzzer');
      }
    }
  };

  // Online WebSocket setup
  const isOnlineActive = playMode === 'online' && phase !== 'landing' && Boolean(roomCode);
  useEffect(() => {
    if (!isOnlineActive) return;
    channelRef.current?.close();
    const ch = connectRoomChannel({
      game: 'bomb',
      roomCode,
      role: networkRole,
      clientId: tabClientId,
      preferredBroker: activeBroker,
      onStatus: (st, br) => {
        setConnectionStatus(st);
        setActiveBroker(br);
        if (st === 'connected' && networkRole === 'guest') {
          const saved = loadRoomSession<{ name: string }>('bomb', roomCode, 'guest');
          if (saved) ch.send('BOMB_JOIN', { name: saved.name }, 'guest');
          else ch.send('BOMB_SYNC_REQ', {}, 'guest');
        }
        if (st === 'connected' && networkRole === 'host') {
          latestActionsRef.current.broadcastNow?.();
        }
      },
      onMessage: (env) => {
        if (networkRole === 'host') {
          latestActionsRef.current.handleHostMessage?.(env);
        } else if (env.type === 'BOMB_STATE') {
          const incoming = env.payload as BombPublicState;
          const prev = lastGuestRef.current;
          lastGuestRef.current = incoming;
          setGuestPublic(incoming);
          setGuestSynced(true);
          if (prev?.phase !== incoming.phase) {
            if (incoming.phase === 'boom') playTone('wrong');
            else if (incoming.phase === 'gameover') playTone('win');
            else if (incoming.phase === 'playing') playTone('buzzer');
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
      const saved = loadRoomSession<{ name: string }>('bomb', roomCode, 'guest');
      if (saved) channelRef.current?.send('BOMB_JOIN', { name: saved.name }, 'guest');
      else channelRef.current?.send('BOMB_SYNC_REQ', {}, 'guest');
    }, 2500);
    return () => clearInterval(iv);
  }, [isOnlineActive, networkRole, guestSynced, connectionStatus, roomCode]);

  useEffect(() => {
    if (!isOnlineActive || networkRole !== 'guest' || !guestPublic) return;
    saveRoomSession('bomb', roomCode, 'guest_view' as any, guestPublic);
  }, [isOnlineActive, networkRole, roomCode, guestPublic]);

  const handleHostCreateOnline = () => {
    playTone('click');
    clearTabState('bomb_local_v1');
    const code = generateRoomCode();
    const hName = (hostNameInput || user?.name || 'المضيف').trim();
    const initPlayers: BombPlayer[] = [
      {
        id: `host-${tabClientId}`,
        clientId: tabClientId,
        name: hName,
        hearts: startingHearts,
        isOnline: true,
        reverseLeft: 1,
        swapLeft: 1,
      },
    ];
    saveRoomSession('bomb', code, 'host', {
      hostClientId: tabClientId,
      broker: 'e',
      phase: 'lobby',
      players: initPlayers,
      startingHearts,
      speedMode,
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
    clearTabState('bomb_local_v1');
    saveRoomSession('bomb', cleanCode, 'guest', { name: cleanName, broker: joinBroker });
    setPlayMode('online');
    setNetworkRole('guest');
    setRoomCode(cleanCode);
    setActiveBroker(joinBroker);
    setGuestPublic(null);
    setGuestSynced(false);
    setJoinModalOpen(false);
    setPhase('lobby');
    setSearchParams(joinBroker !== 'e' ? { room: cleanCode, b: joinBroker } : { room: cleanCode });
  };

  const handleLeaveRoom = () => {
    playTone('click');
    channelRef.current?.close();
    clearRoomSession('bomb', roomCode);
    clearRoomSession('bomb', roomCode, 'guest_view' as any);
    clearTabState('bomb_local_v1');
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
      {
        id: `bloc-${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        name: clean,
        hearts: startingHearts,
        isOnline: false,
        reverseLeft: 1,
        swapLeft: 1,
      },
    ]);
    setNewLocalSeatName('');
  };

  const igniteFuse = (resetHearts = false) => {
    const basePlayers = resetHearts
      ? players.map((p) => ({ ...p, hearts: startingHearts, reverseLeft: 1, swapLeft: 1 }))
      : players;
    if (basePlayers.length < 2) {
      showToast('تحتاج لاعبين اثنين على الأقل لبدء سباق القنبلة!', 'warning');
      return;
    }
    if (resetHearts) setPlayers(basePlayers);
    const alive = basePlayers.filter((p) => p.hearts > 0);
    const startHolder = alive[Math.floor(Math.random() * alive.length)];
    const [minS, maxS] = speedMode === 'fast' ? [12, 20] : speedMode === 'relaxed' ? [22, 34] : [16, 26];
    const fuse = Math.floor(Math.random() * (maxS - minS + 1)) + minS;
    const ch = BOMB_CHALLENGES[Math.floor(Math.random() * BOMB_CHALLENGES.length)];

    setHolderPlayerId(startHolder.id);
    setDirection(1);
    setFuseRemainingSec(fuse);
    setFuseTotalSec(fuse);
    setCurrentChallenge(ch);
    setWordChain([]);
    setWordInput('');
    setPhase('playing');
    playTone('buzzer');
  };

  const viewPhase: BombPhase =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.phase : phase;
  const viewPlayers: BombPlayer[] =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.players : players;
  const viewHolderId =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.holderPlayerId : holderPlayerId;
  const viewDirection =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.direction : direction;
  const viewTension =
    playMode === 'online' && networkRole === 'guest' && guestPublic
      ? guestPublic.tensionLevel
      : computeTension(fuseRemainingSec, fuseTotalSec);
  const viewChallenge =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.currentChallenge : currentChallenge;
  const viewWordChain =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.wordChain : wordChain;
  const viewVictim =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.lastVictimName : lastVictimName;
  const viewWinner =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.winnerName : winnerName;

  const activeHolder = viewPlayers.find((p) => p.id === viewHolderId) || null;
  const myPlayer = viewPlayers.find((p) => p.clientId === tabClientId) || null;
  const isMyBombTurn = playMode === 'local' || (myPlayer !== null && myPlayer.id === viewHolderId);

  const submitBombWord = (e?: React.FormEvent, verbalWord?: string) => {
    e?.preventDefault();
    const cleanW = (verbalWord || wordInput).trim();
    if (!verbalWord && cleanW.length < 2) {
      showToast('اكتب كلمة حقيقية من حرفين على الأقل!', 'warning');
      playTone('wrong');
      return;
    }
    if (!verbalWord && viewWordChain.some((w) => w.word.toLowerCase() === cleanW.toLowerCase())) {
      showToast('هذه الكلمة قيلت للتو! اكتب كلمة أخرى بسرعة!', 'warning');
      playTone('wrong');
      return;
    }
    setWordInput('');
    if (playMode === 'local' || networkRole === 'host') {
      if (!activeHolder) return;
      passBombToNext(players, holderPlayerId, direction, cleanW, activeHolder.name);
    } else {
      channelRef.current?.send('BOMB_PASS', { word: cleanW }, 'guest');
      playTone('correct');
    }
  };

  const triggerPower = (power: 'reverse' | 'swap') => {
    if (!isMyBombTurn) return;
    if (playMode === 'local' || networkRole === 'host') {
      if (!activeHolder) return;
      if (power === 'reverse' && activeHolder.reverseLeft > 0) {
        const nextDir: 1 | -1 = direction === 1 ? -1 : 1;
        setDirection(nextDir);
        const nextPlayers = players.map((p) =>
          p.id === activeHolder.id ? { ...p, reverseLeft: p.reverseLeft - 1 } : p
        );
        setPlayers(nextPlayers);
        passBombToNext(nextPlayers, holderPlayerId, nextDir, '🔄 عكس الاتجاه!', activeHolder.name);
      } else if (power === 'swap' && activeHolder.swapLeft > 0) {
        setPlayers((prev) =>
          prev.map((p) => (p.id === activeHolder.id ? { ...p, swapLeft: p.swapLeft - 1 } : p))
        );
        setCurrentChallenge(BOMB_CHALLENGES[Math.floor(Math.random() * BOMB_CHALLENGES.length)]);
        playTone('buzzer');
      }
    } else {
      channelRef.current?.send('BOMB_POWER', { power }, 'guest');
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
            gameTitle="سباق القنبلة"
            status={connectionStatus}
            role={networkRole}
            onlineCount={Math.max(1, viewPlayers.filter((p) => p.isOnline).length)}
            compact={viewPhase !== 'lobby'}
            onSyncRequest={() => channelRef.current?.send('BOMB_SYNC_REQ', {}, 'guest')}
            onCopySuccess={(msg) => showToast(msg, 'success')}
          />
        )}

        {playMode === 'online' && networkRole === 'guest' && !guestSynced && (
          <div className="mb-6 rounded-3xl poster-card p-8 text-center animate-pop-in">
            <Globe className="h-10 w-10 text-[#D6452D] animate-spin mx-auto" />
            <h2 className="mt-3 font-display text-2xl font-black text-[#151B26]">
              جاري الاتصال بغرفة سباق القنبلة ({roomCode})...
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
              <span className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#151B26] bg-[#FBE5D2] px-3.5 py-1 text-xs font-black text-[#B93822]">
                <Flame className="h-3.5 w-3.5" />
                جديد من ابتكار «من أول» · سرعة وحماس · ٢–١٢ لاعباً
              </span>
              <h1 className="mt-3 font-display text-4xl sm:text-5xl font-black text-[#151B26]">
                سباق القنبلة 💣⚡
              </h1>
              <p className="mt-2.5 text-sm sm:text-base font-medium text-slate-600">
                القنبلة موقتة بفتيل سري وتدور بينكم! أجب عن التحدي قبل أن تنفجر في يدك واستخدم بطاقة «عكس الاتجاه» لتوريط اللي قبلك!
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="rounded-3xl poster-card p-6 border-2 border-[#151B26] shadow-[6px_6px_0px_#D6452D] flex flex-col justify-between">
                <div>
                  <h2 className="font-display text-2xl font-black text-[#151B26]">افتح غرفة أونلاين 🌐</h2>
                  <p className="mt-1.5 text-xs font-semibold text-slate-600">
                    شارك الرابط أو الرمز مع ٢ أو أكثر؛ القنبلة تنتقل مباشرة بين شاشاتكم لحظياً!
                  </p>
                  <input
                    type="text"
                    value={hostNameInput}
                    onChange={(e) => setHostNameInput(e.target.value)}
                    placeholder="اسمك..."
                    className="mt-3 w-full rounded-xl border-2 border-[#151B26] bg-[#FAF6EE] px-3 py-2 text-xs font-bold"
                  />
                </div>
                <button type="button" onClick={handleHostCreateOnline} className="btn-coral mt-5 w-full rounded-xl py-3 text-sm font-black">
                  إنشاء غرفة أونلاين 🌐
                </button>
              </div>

              <div className="rounded-3xl poster-card p-6 border-2 border-[#151B26] shadow-[6px_6px_0px_#5B21B6] flex flex-col justify-between">
                <div>
                  <h2 className="font-display text-2xl font-black text-[#151B26]">انضم برمز الغرفة 🔑</h2>
                  <p className="mt-1.5 text-xs font-semibold text-slate-600">
                    وصلك رمز من ٦ خانات أو رابط الغرفة؟ ادخل التحدي فوراً من جوالك.
                  </p>
                </div>
                <button type="button" onClick={() => setJoinModalOpen(true)} className="btn-lavender mt-5 w-full rounded-xl py-3 text-sm font-black">
                  انضم برمز المضيف 🔑
                </button>
              </div>

              <div className="rounded-3xl poster-card p-6 border-2 border-[#151B26] shadow-[6px_6px_0px_#0D7C66] flex flex-col justify-between">
                <div>
                  <h2 className="font-display text-2xl font-black text-[#151B26]">لعب في المجلس 📱</h2>
                  <p className="mt-1.5 text-xs font-semibold text-slate-600">
                    أضف أسماء الموجودين ومرّر الجوال بالدائرة بعد كل إجابة شفهية قبل ما تنفجر!
                  </p>
                </div>
                <button type="button" onClick={handleHostCreateLocal} className="btn-mint mt-5 w-full rounded-xl py-3 text-sm font-black">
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
                  تجهيز سباق القنبلة ({viewPlayers.length} / ١٢)
                </h1>
                <p className="text-xs font-bold text-slate-500 mt-1">كل لاعب يملك بطاقة «عكس الاتجاه 🔄» و«تغيير التحدي 🔀»</p>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={handleLeaveRoom} className="btn-ghost-arena rounded-xl px-4 py-2 text-xs font-black text-rose-700">
                  خروج
                </button>
                {isHost && (
                  <button type="button" onClick={() => igniteFuse(true)} className="btn-coral rounded-xl px-5 py-2.5 text-xs sm:text-sm font-black inline-flex items-center gap-1.5">
                    <Flame className="h-4 w-4" />
                    اشعل الفتيل وابدأ! 💣
                  </button>
                )}
              </div>
            </div>

            {isHost && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border-2 border-[#151B26] bg-[#FAF6EE] p-4 space-y-3">
                  <div className="text-xs font-black text-[#151B26]">إعداد القلوب وسرعة الفتيل</div>
                  <div className="flex gap-2">
                    {[2, 3, 5].map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => {
                          setStartingHearts(h);
                          setPlayers((prev) => prev.map((p) => ({ ...p, hearts: h })));
                        }}
                        className={`flex-1 rounded-xl border-2 border-[#151B26] py-1.5 text-xs font-black ${
                          startingHearts === h ? 'bg-[#D6452D] text-white' : 'bg-white'
                        }`}
                      >
                        ❤️ ×{h}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    {[
                      { id: 'fast', label: 'سريع 🔥' },
                      { id: 'balanced', label: 'متوازن ⚡' },
                      { id: 'relaxed', label: 'هادئ 🌴' },
                    ].map((sp) => (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => setSpeedMode(sp.id as any)}
                        className={`flex-1 rounded-xl border-2 border-[#151B26] py-1.5 text-xs font-black ${
                          speedMode === sp.id ? 'bg-[#5B21B6] text-white' : 'bg-white'
                        }`}
                      >
                        {sp.label}
                      </button>
                    ))}
                  </div>
                </div>

                <form onSubmit={addLocalSeat} className="rounded-2xl border-2 border-[#151B26] bg-[#FAF6EE] p-4 space-y-2.5">
                  <div className="text-xs font-black text-[#151B26]">إضافة لاعب محلي (بدون جوال)</div>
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
                <div key={p.id} className="rounded-2xl border-2 border-[#151B26] bg-white p-3 text-center relative">
                  {isHost && p.clientId !== tabClientId && (
                    <button
                      type="button"
                      onClick={() => setPlayers((prev) => prev.filter((x) => x.id !== p.id))}
                      className="absolute top-2 left-2 text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <div className="font-display text-sm font-black text-[#151B26]">{p.name}</div>
                  <div className="mt-1 flex justify-center gap-0.5 text-rose-500">
                    {Array.from({ length: p.hearts }).map((_, i) => (
                      <Heart key={i} className="h-3.5 w-3.5 fill-rose-500" />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* PLAYING PHASE */}
        {viewPhase === 'playing' && viewChallenge && (
          <div className="space-y-6 animate-pop-in">
            {/* Tension Indicator + Active Holder */}
            <div
              className={`rounded-3xl border-2 border-[#151B26] p-6 sm:p-8 text-white text-center shadow-[8px_8px_0px_#151B26] transition-colors ${
                viewTension === 'critical'
                  ? 'bg-[#D6452D] animate-pulse'
                  : viewTension === 'warm'
                    ? 'bg-[#B45309]'
                    : 'bg-[#1B162A]'
              }`}
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-black/30 px-4 py-1 text-xs font-black">
                <Bomb className="h-4 w-4 text-[#F4C95D]" />
                {viewTension === 'critical'
                  ? '⚠️ الفتيل على وشك الانفجار!'
                  : viewTension === 'warm'
                    ? '🔥 القنبلة تسخن...'
                    : '⏳ القنبلة مشتعلة وتدور'}
                <span>· {viewDirection === 1 ? 'مع الاتجاه ➡️' : 'عكس الاتجاه ⬅️'}</span>
              </div>

              <h2 className="mt-4 font-display text-3xl sm:text-4xl font-black text-[#F4C95D]">
                {activeHolder?.name ? `💣 بيد «${activeHolder.name}» الآن!` : 'القنبلة تدور!'}
              </h2>

              <div className="mt-5 mx-auto max-w-xl rounded-2xl border-2 border-white/25 bg-black/25 p-5">
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <span className="font-display text-xl sm:text-2xl font-black text-white">
                    {viewChallenge.prompt}
                  </span>
                  {viewChallenge.letter && (
                    <span className="rounded-xl bg-[#10D9A3] border border-[#0E0B17] px-3 py-0.5 font-display text-lg font-black text-[#0A1F1C]">
                      حرف «{viewChallenge.letter}»
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-[11px] font-semibold text-white/75">تلميح: {viewChallenge.hint}</p>
              </div>
            </div>

            {/* Active Action Panel */}
            <div className="rounded-3xl poster-card p-6 space-y-4">
              {isMyBombTurn ? (
                <>
                  <form onSubmit={(e) => submitBombWord(e)} className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="text"
                      value={wordInput}
                      onChange={(e) => setWordInput(e.target.value)}
                      placeholder="اكتب الكلمة واضغط Enter فوراً..."
                      autoFocus
                      className="flex-1 rounded-xl border-2 border-[#151B26] bg-[#FAF6EE] px-4 py-3 text-base font-black"
                    />
                    <button type="submit" className="btn-coral rounded-xl px-6 py-3 text-sm font-black inline-flex items-center justify-center gap-2">
                      <Send className="h-4 w-4" />
                      مرّر القنبلة 💣
                    </button>
                  </form>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {playMode === 'local' && (
                      <button
                        type="button"
                        onClick={() => submitBombWord(undefined, '🎤 إجابة شفهية')}
                        className="btn-mint rounded-xl px-4 py-2 text-xs font-black"
                      >
                        جاوب شفهياً — مرّر للي بعده 🎤
                      </button>
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={(activeHolder?.reverseLeft ?? 0) <= 0}
                        onClick={() => triggerPower('reverse')}
                        className="btn-ghost-arena rounded-xl px-3.5 py-2 text-xs font-black disabled:opacity-40 inline-flex items-center gap-1"
                      >
                        <RefreshCw className="h-3.5 w-3.5 text-[#0D7C66]" />
                        عكس الاتجاه 🔄 ({activeHolder?.reverseLeft ?? 0})
                      </button>
                      <button
                        type="button"
                        disabled={(activeHolder?.swapLeft ?? 0) <= 0}
                        onClick={() => triggerPower('swap')}
                        className="btn-ghost-arena rounded-xl px-3.5 py-2 text-xs font-black disabled:opacity-40 inline-flex items-center gap-1"
                      >
                        <Shuffle className="h-3.5 w-3.5 text-[#5B21B6]" />
                        تغيير التحدي 🔀 ({activeHolder?.swapLeft ?? 0})
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-center py-3 text-sm font-black text-slate-600">
                  ⏳ القنبلة الآن في يد «{activeHolder?.name}» — استعد إذا وصلك الدور!
                </div>
              )}

              {/* Live Word Chain & Hearts Row */}
              <div className="pt-3 border-t border-[#151B26]/10 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-black text-slate-500">سلسلة الكلمات المرسلة</span>
                    {viewWordChain.length > 0 && !isMyBombTurn && playMode === 'online' && (
                      <button
                        type="button"
                        onClick={() => {
                          if (networkRole === 'host') {
                            const lastEntry = wordChain[wordChain.length - 1];
                            const culprit = players.find((p) => p.name === lastEntry?.playerName && p.hearts > 0);
                            if (culprit && culprit.id !== holderPlayerId) {
                              setHolderPlayerId(culprit.id);
                              setWordChain(wordChain.slice(0, -1));
                              playTone('wrong');
                              showToast(`❌ تم الاعتراض على «${lastEntry.word}» — رجعت القنبلة لـ «${culprit.name}»!`, 'warning');
                            }
                          } else {
                            channelRef.current?.send('BOMB_CHALLENGE_RETURN', {}, 'guest');
                          }
                        }}
                        className="rounded-lg border border-[#D6452D] bg-[#FDECE8] px-2.5 py-0.5 text-[10px] font-black text-[#B93822] hover:bg-[#D6452D] hover:text-white transition"
                      >
                        اعترض على الكلمة ❌
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {viewWordChain.length === 0 ? (
                      <span className="text-[11px] font-bold text-slate-400">لم تُرسل كلمة بعد...</span>
                    ) : (
                      viewWordChain.map((w) => (
                        <span key={w.id} className="rounded-lg border border-[#151B26]/30 bg-[#FAF6EE] px-2.5 py-1 text-xs font-bold text-[#151B26]">
                          <strong className="text-[#0D7C66]">{w.playerName}:</strong> {w.word}
                        </span>
                      ))
                    )}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-black text-slate-500 mb-2">قلوب اللاعبين ❤️</div>
                  <div className="flex flex-wrap gap-2">
                    {viewPlayers.map((p) => (
                      <div
                        key={p.id}
                        className={`rounded-xl border-2 px-3 py-1.5 text-xs font-black flex items-center gap-1.5 ${
                          p.id === viewHolderId
                            ? 'border-[#D6452D] bg-[#FBE5D2] text-[#7F1D1D]'
                            : p.hearts <= 0
                              ? 'border-slate-300 bg-slate-100 text-slate-600 opacity-50 line-through'
                              : 'border-[#151B26] bg-white text-[#151B26]'
                        }`}
                      >
                        <span>{p.name}</span>
                        <span className="text-rose-500">{'❤️'.repeat(Math.max(0, p.hearts))}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* BOOM SUMMARY */}
        {viewPhase === 'boom' && (
          <div className="rounded-3xl border-2 border-[#151B26] bg-[#1B162A] p-8 text-center text-white space-y-5 shadow-[8px_8px_0px_#D6452D] animate-pop-in">
            <div className="text-5xl">💥</div>
            <h2 className="font-display text-3xl sm:text-4xl font-black text-[#F4C95D]">
              انفجرت القنبلة في يد «{viewVictim}»!
            </h2>
            <p className="text-sm font-bold text-slate-300">خسر قلباً واحداً — والبقية لا يزالون في المنافسة!</p>
            <div className="flex flex-wrap justify-center gap-2.5">
              {viewPlayers.map((p) => (
                <div key={p.id} className="rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-black">
                  {p.name}: {p.hearts > 0 ? '❤️'.repeat(p.hearts) : '💀 خرج'}
                </div>
              ))}
            </div>
            {isHost && (
              <button type="button" onClick={() => igniteFuse(false)} className="btn-coral rounded-xl px-7 py-3 text-sm font-black inline-flex items-center gap-2">
                <Flame className="h-4 w-4" />
                إشعال الجولة التالية 💣
              </button>
            )}
          </div>
        )}

        {/* GAMEOVER */}
        {viewPhase === 'gameover' && (
          <div className="rounded-3xl poster-card p-8 text-center space-y-5 animate-pop-in">
            <Trophy className="h-14 w-14 text-amber-500 mx-auto" />
            <h1 className="font-display text-3xl sm:text-4xl font-black text-[#151B26]">
              👑 الناجي الوحيد وبطل القنبلة: {viewWinner}!
            </h1>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              {isHost && (
                <button type="button" onClick={() => igniteFuse(true)} className="btn-mint rounded-xl px-6 py-3 text-sm font-black inline-flex items-center gap-2">
                  <RotateCcw className="h-4 w-4" />
                  جولة جديدة للجميع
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
            className="w-full max-w-md rounded-3xl border-2 border-[#151B26] bg-white p-6 sm:p-7 shadow-[8px_8px_0px_#D6452D] space-y-4 animate-pop-in"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-black text-[#151B26]">انضم لسباق القنبلة 💣</h2>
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
            <button type="submit" className="btn-coral w-full rounded-xl py-3 text-sm font-black">
              دخول الغرفة الآن 🌐
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
