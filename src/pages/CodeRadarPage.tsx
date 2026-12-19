import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Plus,
  Send,
  Trophy,
  RotateCcw,
  ArrowRight,
  X,
  Eye,
  EyeOff,
  Radio,
  Sparkles,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { RoomInviteBanner } from '../components/RoomInviteBanner';
import { CODE_RADAR_WORDS } from '../data/newGamesData';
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

type RadarPhase = 'landing' | 'lobby' | 'playing' | 'gameover';
type TileRole = 'green' | 'red' | 'neutral' | 'bomb';

interface RadarPlayer {
  id: string;
  clientId?: string;
  name: string;
  team: 1 | 2;
  isLeader: boolean;
  isOnline: boolean;
  publicJwk?: JsonWebKey | null;
}

interface RadarTile {
  idx: number;
  word: string;
  revealed: boolean;
  revealedRole?: TileRole;
}

interface RadarPublicState {
  roomCode: string;
  hostClientId: string;
  phase: RadarPhase;
  coopMode: boolean;
  players: RadarPlayer[];
  tiles: RadarTile[];
  currentTurnTeam: 1 | 2;
  activeClue: { word: string; count: number; sender: string } | null;
  greenRemaining: number;
  redRemaining: number;
  turnsLeftCoop: number;
  winnerText: string;
  secretKeyMap?: TileRole[];
}

export const CodeRadarPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, playTone, showToast } = useApp();

  const [tabClientId] = useState(() => getTabClientId('radar'));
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
  const [phase, setPhase] = useState<RadarPhase>('landing');
  const [coopMode, setCoopMode] = useState<boolean>(false);
  const [players, setPlayers] = useState<RadarPlayer[]>([]);
  const [hostNameInput, setHostNameInput] = useState(() => user?.name || 'المضيف');
  const [newLocalSeatName, setNewLocalSeatName] = useState('');

  const [words, setWords] = useState<string[]>([]);
  const [secretKeyMap, setSecretKeyMap] = useState<TileRole[]>([]);
  const [revealedFlags, setRevealedFlags] = useState<boolean[]>(Array(16).fill(false));
  const [currentTurnTeam, setCurrentTurnTeam] = useState<1 | 2>(1);
  const [turnsLeftCoop, setTurnsLeftCoop] = useState<number>(7);
  const [activeClue, setActiveClue] = useState<{ word: string; count: number; sender: string } | null>(null);
  const [clueWordInput, setClueWordInput] = useState('');
  const [clueCountInput, setClueCountInput] = useState<number>(2);
  const [winnerText, setWinnerText] = useState('');

  // Local / Leader toggle to view secret grid cleanly without accidental glance
  const [showLeaderOverlay, setShowLeaderOverlay] = useState(false);

  // Guest mirrors
  const [guestPublic, setGuestPublic] = useState<RadarPublicState | null>(null);
  const [guestLeaderKeyMap, setGuestLeaderKeyMap] = useState<TileRole[] | null>(null);

  const channelRef = useRef<RoomChannel | null>(null);
  const cryptoCtxRef = useRef<PeerCryptoContext | null>(null);
  const hostStateRef = useRef<any>({});
  const lastGuestRef = useRef<RadarPublicState | null>(null);
  const latestActionsRef = useRef<any>({});

  const isHost = playMode === 'local' || networkRole === 'host';
  const inviteUrl = buildInviteUrl('/games/radar/play', roomCode, activeBroker);

  useEffect(() => {
    createPeerCryptoContext().then((ctx) => {
      cryptoCtxRef.current = ctx;
    });
  }, []);

  useEffect(() => {
    const { room, broker } = getRoomParamsFromLocation(searchParams);
    if (!room) {
      const savedLocal = loadTabState<any>('radar_local_v1');
      if (savedLocal && savedLocal.phase && savedLocal.phase !== 'landing') {
        setPlayMode('local');
        setPhase(savedLocal.phase);
        setCoopMode(Boolean(savedLocal.coopMode));
        setPlayers(savedLocal.players || []);
        setWords(savedLocal.words || []);
        setSecretKeyMap(savedLocal.secretKeyMap || []);
        setRevealedFlags(savedLocal.revealedFlags || Array(16).fill(false));
        setCurrentTurnTeam(savedLocal.currentTurnTeam || 1);
        setTurnsLeftCoop(savedLocal.turnsLeftCoop ?? 7);
        setActiveClue(savedLocal.activeClue || null);
        setWinnerText(savedLocal.winnerText || '');
      }
      return;
    }

    const savedHost = loadRoomSession<any>('radar', room, 'host');
    if (savedHost && savedHost.hostClientId === tabClientId) {
      setPlayMode('online');
      setNetworkRole('host');
      setRoomCode(room);
      setActiveBroker(savedHost.broker || broker);
      setPhase(savedHost.phase || 'lobby');
      setCoopMode(Boolean(savedHost.coopMode));
      setPlayers(savedHost.players || []);
      setWords(savedHost.words || []);
      setSecretKeyMap(savedHost.secretKeyMap || []);
      setRevealedFlags(savedHost.revealedFlags || Array(16).fill(false));
      setCurrentTurnTeam(savedHost.currentTurnTeam || 1);
      setTurnsLeftCoop(savedHost.turnsLeftCoop ?? 7);
      setActiveClue(savedHost.activeClue || null);
      setWinnerText(savedHost.winnerText || '');
      return;
    }

    const savedGuest = loadRoomSession<{ name: string; broker?: BrokerId }>('radar', room, 'guest');
    if (savedGuest) {
      const savedView = loadRoomSession<{ guestPublic: RadarPublicState | null; guestLeaderKeyMap: TileRole[] | null }>(
        'radar',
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
        setGuestLeaderKeyMap(savedView.guestLeaderKeyMap || null);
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

  const sendSecretMapToLeader = useCallback(
    async (player: RadarPlayer, keyMap: TileRole[]) => {
      if (!player.isLeader || !player.isOnline || !player.clientId || player.clientId === tabClientId) return;
      const envelope = await encryptSecretPayload(
        { keyMap },
        cryptoCtxRef.current,
        player.publicJwk,
        `${roomCode}_${player.clientId}`
      );
      channelRef.current?.send('RADAR_KEY_PRIVATE', { targetClientId: player.clientId, envelope }, 'host');
    },
    [roomCode, tabClientId]
  );

  const countRemaining = (role: TileRole, flags: boolean[], map: TileRole[]) =>
    map.reduce((acc, r, i) => (r === role && !flags[i] ? acc + 1 : acc), 0);

  const buildPublicState = useCallback((): RadarPublicState => {
    const tiles: RadarTile[] = words.map((w, idx) => ({
      idx,
      word: w,
      revealed: Boolean(revealedFlags[idx]) || phase === 'gameover',
      ...(revealedFlags[idx] || phase === 'gameover' ? { revealedRole: secretKeyMap[idx] } : {}),
    }));
    return {
      roomCode,
      hostClientId: tabClientId,
      phase,
      coopMode,
      players,
      tiles,
      currentTurnTeam,
      activeClue,
      greenRemaining: countRemaining('green', revealedFlags, secretKeyMap),
      redRemaining: countRemaining('red', revealedFlags, secretKeyMap),
      turnsLeftCoop,
      winnerText,
      ...(phase === 'gameover' ? { secretKeyMap } : {}),
    };
  }, [
    words,
    revealedFlags,
    phase,
    secretKeyMap,
    roomCode,
    tabClientId,
    coopMode,
    players,
    currentTurnTeam,
    activeClue,
    turnsLeftCoop,
    winnerText,
  ]);

  const broadcastState = useCallback(() => {
    if (playMode !== 'online' || networkRole !== 'host') return;
    channelRef.current?.send('RADAR_STATE', buildPublicState(), 'host');
    saveRoomSession('radar', roomCode, 'host', {
      hostClientId: tabClientId,
      broker: activeBroker,
      phase,
      coopMode,
      players,
      words,
      secretKeyMap,
      revealedFlags,
      currentTurnTeam,
      turnsLeftCoop,
      activeClue,
      winnerText,
    });
  }, [
    playMode,
    networkRole,
    buildPublicState,
    roomCode,
    tabClientId,
    activeBroker,
    phase,
    coopMode,
    players,
    words,
    secretKeyMap,
    revealedFlags,
    currentTurnTeam,
    turnsLeftCoop,
    activeClue,
    winnerText,
  ]);

  useEffect(() => {
    if (playMode === 'online' && networkRole === 'host' && phase !== 'landing') {
      broadcastState();
    }
  }, [playMode, networkRole, phase, broadcastState]);

  useEffect(() => {
    if (playMode === 'local' && phase !== 'landing') {
      saveTabState('radar_local_v1', {
        phase,
        coopMode,
        players,
        words,
        secretKeyMap,
        revealedFlags,
        currentTurnTeam,
        turnsLeftCoop,
        activeClue,
        winnerText,
      });
    }
  }, [
    playMode,
    phase,
    coopMode,
    players,
    words,
    secretKeyMap,
    revealedFlags,
    currentTurnTeam,
    turnsLeftCoop,
    activeClue,
    winnerText,
  ]);

  const tapWordTile = useCallback(
    (tileIdx: number, curFlags: boolean[], keyMap: TileRole[], isCoop: boolean, curTeam: 1 | 2, coopLeft: number) => {
      if (curFlags[tileIdx]) return;
      const nextFlags = [...curFlags];
      nextFlags[tileIdx] = true;
      setRevealedFlags(nextFlags);

      const tileRole = keyMap[tileIdx];
      if (tileRole === 'bomb') {
        playTone('wrong');
        setWinnerText(
          isCoop
            ? '💥 اصطدمتم بالقنبلة السوداء! انتهت المهمة.'
            : `💥 ضغط الفريق ${curTeam === 1 ? 'الأخضر' : 'الأحمر'} على القنبلة — انتصر الفريق ${
                curTeam === 1 ? 'الأحمر 🔴!' : 'الأخضر 🟢!'
              }`
        );
        setPhase('gameover');
        return;
      }

      const greenLeft = countRemaining('green', nextFlags, keyMap);
      const redLeft = countRemaining('red', nextFlags, keyMap);

      if (greenLeft === 0) {
        playTone('win');
        setWinnerText(
          isCoop
            ? '🏆 كشفتم جميع الكلمات السرية الثمانية ونجحت المهمة التعاونية!'
            : '🟢 انتصر الفريق الأخضر بكشف كل شفراته!'
        );
        setPhase('gameover');
        return;
      }

      if (!isCoop && redLeft === 0) {
        playTone('win');
        setWinnerText('🔴 انتصر الفريق الأحمر بكشف كل شفراته!');
        setPhase('gameover');
        return;
      }

      if (isCoop) {
        if (tileRole !== 'green') {
          playTone('wrong');
          const nextTurns = coopLeft - 1;
          setTurnsLeftCoop(nextTurns);
          setActiveClue(null);
          if (nextTurns <= 0) {
            setWinnerText('⏳ انتهت المحاولات قبل كشف كل الشفرات!');
            setPhase('gameover');
          }
        } else {
          playTone('correct');
        }
        return;
      }

      // Duel mode
      const myTargetRole: TileRole = curTeam === 1 ? 'green' : 'red';
      if (tileRole === myTargetRole) {
        playTone('correct');
      } else {
        playTone('wrong');
        setCurrentTurnTeam(curTeam === 1 ? 2 : 1);
        setActiveClue(null);
      }
    },
    [playTone]
  );

  hostStateRef.current = {
    phase,
    coopMode,
    players,
    revealedFlags,
    secretKeyMap,
    currentTurnTeam,
    turnsLeftCoop,
  };

  latestActionsRef.current.broadcastNow = broadcastState;
  latestActionsRef.current.handleHostMessage = (env: { type: string; payload: any; senderId: string }) => {
    const st = hostStateRef.current;
    if (env.type === 'RADAR_JOIN') {
      const { name, publicJwk } = env.payload as { name: string; publicJwk?: JsonWebKey | null };
      const cleanName = (name || 'عميل').trim().slice(0, 22);
      const cur: RadarPlayer[] = st.players || [];
      const idx = cur.findIndex((p) => p.clientId === env.senderId);
      if (idx >= 0) {
        const next = [...cur];
        next[idx] = { ...next[idx], name: cleanName, isOnline: true, publicJwk: publicJwk ?? next[idx].publicJwk };
        setPlayers(next);
        if (st.phase === 'playing' && next[idx].isLeader) {
          sendSecretMapToLeader(next[idx], st.secretKeyMap);
        }
      } else if (cur.length < 12) {
        const assignedTeam: 1 | 2 = st.coopMode ? 1 : cur.length % 2 === 0 ? 1 : 2;
        setPlayers([
          ...cur,
          {
            id: `rp-${env.senderId}`,
            clientId: env.senderId,
            name: cleanName,
            team: assignedTeam,
            isLeader: false,
            isOnline: true,
            publicJwk,
          },
        ]);
        playTone('correct');
        showToast(`🛰️ انضم «${cleanName}» لرادار الشفرة!`, 'success');
      }
      return;
    }

    if (env.type === 'RADAR_SYNC_REQ') {
      broadcastState();
      return;
    }

    if (env.type === 'RADAR_CLUE' && st.phase === 'playing') {
      const { word, count } = env.payload as { word: string; count: number };
      const senderP = (st.players as RadarPlayer[]).find((p) => p.clientId === env.senderId);
      if (!senderP || !word?.trim()) return;
      setActiveClue({ word: word.trim(), count: Math.max(1, Math.min(6, count || 1)), sender: senderP.name });
      playTone('buzzer');
      return;
    }

    if (env.type === 'RADAR_TAP_TILE' && st.phase === 'playing') {
      const { tileIdx } = env.payload as { tileIdx: number };
      if (typeof tileIdx !== 'number') return;
      tapWordTile(tileIdx, st.revealedFlags, st.secretKeyMap, st.coopMode, st.currentTurnTeam, st.turnsLeftCoop);
      return;
    }

    if (env.type === 'RADAR_END_TURN' && st.phase === 'playing') {
      if (st.coopMode) {
        const nextT = st.turnsLeftCoop - 1;
        setTurnsLeftCoop(nextT);
        setActiveClue(null);
        if (nextT <= 0) {
          setWinnerText('⏳ انتهت الجولات قبل كشف كل الشفرات!');
          setPhase('gameover');
        }
      } else {
        setCurrentTurnTeam(st.currentTurnTeam === 1 ? 2 : 1);
        setActiveClue(null);
      }
      playTone('click');
    }
  };

  const isOnlineActive = playMode === 'online' && phase !== 'landing' && Boolean(roomCode);
  useEffect(() => {
    if (!isOnlineActive) return;
    channelRef.current?.close();
    const ch = connectRoomChannel({
      game: 'radar',
      roomCode,
      role: networkRole,
      clientId: tabClientId,
      preferredBroker: activeBroker,
      onStatus: (st, br) => {
        setConnectionStatus(st);
        setActiveBroker(br);
        if (st === 'connected' && networkRole === 'guest') {
          const saved = loadRoomSession<{ name: string }>('radar', roomCode, 'guest');
          if (saved) ch.send('RADAR_JOIN', { name: saved.name, publicJwk: cryptoCtxRef.current?.publicJwk || null }, 'guest');
          else ch.send('RADAR_SYNC_REQ', {}, 'guest');
        }
        if (st === 'connected' && networkRole === 'host') {
          latestActionsRef.current.broadcastNow?.();
        }
      },
      onMessage: async (env) => {
        if (networkRole === 'host') {
          latestActionsRef.current.handleHostMessage?.(env);
        } else if (env.type === 'RADAR_STATE') {
          const incoming = env.payload as RadarPublicState;
          lastGuestRef.current = incoming;
          setGuestPublic(incoming);
          setGuestSynced(true);
          if (incoming.phase === 'lobby') setGuestLeaderKeyMap(null);
        } else if (env.type === 'RADAR_KEY_PRIVATE') {
          const { targetClientId, envelope } = env.payload as {
            targetClientId: string;
            envelope: EncryptedEnvelope;
          };
          if (targetClientId !== tabClientId) return;
          const dec = await decryptSecretPayload<{ keyMap: TileRole[] }>(
            envelope,
            cryptoCtxRef.current,
            `${roomCode}_${tabClientId}`
          );
          if (dec?.keyMap) setGuestLeaderKeyMap(dec.keyMap);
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
      const saved = loadRoomSession<{ name: string }>('radar', roomCode, 'guest');
      if (saved) {
        channelRef.current?.send('RADAR_JOIN', { name: saved.name, publicJwk: cryptoCtxRef.current?.publicJwk || null }, 'guest');
      } else {
        channelRef.current?.send('RADAR_SYNC_REQ', {}, 'guest');
      }
    }, 2500);
    return () => clearInterval(iv);
  }, [isOnlineActive, networkRole, guestSynced, connectionStatus, roomCode]);

  useEffect(() => {
    if (!isOnlineActive || networkRole !== 'guest' || !guestPublic) return;
    saveRoomSession('radar', roomCode, 'guest_view' as any, { guestPublic, guestLeaderKeyMap });
  }, [isOnlineActive, networkRole, roomCode, guestPublic, guestLeaderKeyMap]);

  const handleHostCreateOnline = () => {
    playTone('click');
    clearTabState('radar_local_v1');
    const code = generateRoomCode();
    const hName = (hostNameInput || user?.name || 'المضيف').trim();
    const initPlayers: RadarPlayer[] = [
      { id: `host-${tabClientId}`, clientId: tabClientId, name: hName, team: 1, isLeader: true, isOnline: true },
    ];
    saveRoomSession('radar', code, 'host', { hostClientId: tabClientId, broker: 'e', phase: 'lobby', players: initPlayers });
    setPlayMode('online');
    setNetworkRole('host');
    setRoomCode(code);
    setActiveBroker('e');
    setPlayers(initPlayers);
    setCoopMode(false);
    setPhase('lobby');
    setSearchParams({ room: code });
  };

  const handleHostCreateLocal = () => {
    playTone('click');
    setPlayMode('local');
    setNetworkRole('host');
    setPlayers([
      { id: 'rloc-1', name: 'قائد الأخضر', team: 1, isLeader: true, isOnline: false },
      { id: 'rloc-2', name: 'فريق الميدان', team: 2, isLeader: true, isOnline: false },
    ]);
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
    clearTabState('radar_local_v1');
    saveRoomSession('radar', cleanCode, 'guest', { name: cleanName, broker: joinBroker });
    setPlayMode('online');
    setNetworkRole('guest');
    setRoomCode(cleanCode);
    setActiveBroker(joinBroker);
    setGuestPublic(null);
    setGuestLeaderKeyMap(null);
    setGuestSynced(false);
    setJoinModalOpen(false);
    setPhase('lobby');
    setSearchParams(joinBroker !== 'e' ? { room: cleanCode, b: joinBroker } : { room: cleanCode });
  };

  const handleLeaveRoom = () => {
    playTone('click');
    channelRef.current?.close();
    clearRoomSession('radar', roomCode);
    clearRoomSession('radar', roomCode, 'guest_view' as any);
    clearTabState('radar_local_v1');
    setGuestPublic(null);
    setPlayMode('local');
    setNetworkRole('host');
    setSearchParams({});
    setPhase('landing');
  };

  const startRadarMatch = async () => {
    if (players.length < 2) {
      showToast('تحتاج لاعبين اثنين على الأقل لبدء رادار الشفرة!', 'warning');
      return;
    }
    const chosenWords = [...CODE_RADAR_WORDS].sort(() => Math.random() - 0.5).slice(0, 16);
    const roles: TileRole[] = coopMode
      ? [
          ...Array(8).fill('green'),
          ...Array(7).fill('neutral'),
          'bomb',
        ]
      : [
          ...Array(6).fill('green'),
          ...Array(5).fill('red'),
          ...Array(4).fill('neutral'),
          'bomb',
        ];
    const shuffledRoles = roles.sort(() => Math.random() - 0.5) as TileRole[];

    setWords(chosenWords);
    setSecretKeyMap(shuffledRoles);
    setRevealedFlags(Array(16).fill(false));
    setCurrentTurnTeam(1);
    setTurnsLeftCoop(7);
    setActiveClue(null);
    setWinnerText('');
    setShowLeaderOverlay(false);
    setPhase('playing');
    playTone('buzzer');

    if (playMode === 'online') {
      for (const p of players) {
        if (p.isLeader) await sendSecretMapToLeader(p, shuffledRoles);
      }
    }
  };

  const viewPhase: RadarPhase =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.phase : phase;
  const viewCoop =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.coopMode : coopMode;
  const viewPlayers: RadarPlayer[] =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.players : players;
  const viewTiles: RadarTile[] =
    playMode === 'online' && networkRole === 'guest' && guestPublic
      ? guestPublic.tiles
      : words.map((w, idx) => ({
          idx,
          word: w,
          revealed: Boolean(revealedFlags[idx]) || phase === 'gameover',
          ...(revealedFlags[idx] || phase === 'gameover' ? { revealedRole: secretKeyMap[idx] } : {}),
        }));
  const viewTurnTeam =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.currentTurnTeam : currentTurnTeam;
  const viewClue =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.activeClue : activeClue;
  const viewGreenLeft =
    playMode === 'online' && networkRole === 'guest' && guestPublic
      ? guestPublic.greenRemaining
      : countRemaining('green', revealedFlags, secretKeyMap);
  const viewRedLeft =
    playMode === 'online' && networkRole === 'guest' && guestPublic
      ? guestPublic.redRemaining
      : countRemaining('red', revealedFlags, secretKeyMap);
  const viewCoopTurns =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.turnsLeftCoop : turnsLeftCoop;
  const viewWinnerText =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.winnerText : winnerText;

  const myPlayer = viewPlayers.find((p) => p.clientId === tabClientId) || null;
  const mySecretKeyMap: TileRole[] | null =
    playMode === 'online' && networkRole === 'guest'
      ? guestLeaderKeyMap
      : playMode === 'local'
        ? secretKeyMap
        : myPlayer?.isLeader
          ? secretKeyMap
          : null;

  const tileColorClass = (role?: TileRole, isSecretHint = false) => {
    if (role === 'green') return isSecretHint ? 'border-[#0D7C66] bg-[#E6F7F2] text-[#064E3B]' : 'bg-[#0D7C66] text-white border-[#151B26]';
    if (role === 'red') return isSecretHint ? 'border-[#D6452D] bg-[#FDECE8] text-[#991B1B]' : 'bg-[#D6452D] text-white border-[#151B26]';
    if (role === 'bomb') return isSecretHint ? 'border-[#151B26] bg-[#151B26] text-[#F4C95D]' : 'bg-[#151B26] text-[#F4C95D] border-[#F4C95D]';
    if (role === 'neutral') return isSecretHint ? 'border-slate-400 bg-slate-100 text-slate-600' : 'bg-[#D6CEE8] text-[#151B26] border-[#151B26]';
    return 'bg-white text-[#151B26] border-[#151B26] hover:bg-[#FAF6EE]';
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar variant="game" />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 py-8">
        {playMode === 'online' && viewPhase !== 'landing' && (
          <RoomInviteBanner
            roomCode={roomCode}
            inviteUrl={inviteUrl}
            gameTitle="رادار الشفرة 🛰️"
            status={connectionStatus}
            role={networkRole}
            onlineCount={Math.max(1, viewPlayers.filter((p) => p.isOnline).length)}
            compact={viewPhase !== 'lobby'}
            onSyncRequest={() => channelRef.current?.send('RADAR_SYNC_REQ', {}, 'guest')}
            onCopySuccess={(msg) => showToast(msg, 'success')}
          />
        )}

        {/* LANDING */}
        {viewPhase === 'landing' && (
          <div className="space-y-8 animate-pop-in">
            <div className="text-center max-w-2xl mx-auto">
              <span className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#151B26] bg-[#151B26] px-3.5 py-1 text-xs font-black text-[#F4C95D]">
                تعاوني ٢+ أو تحدّي فريقين · شبكة ١٦ كلمة سريّة 🛰️
              </span>
              <h1 className="mt-3 font-display text-4xl sm:text-5xl font-black text-[#151B26]">
                رادار الشفرة 🛰️
              </h1>
              <p className="mt-2.5 text-sm sm:text-base font-medium text-slate-600">
                قائد الشفرة يرى الخريطة السرية على جواله ويعطي تلميحاً من كلمة واحدة + رقم؛ وعلى الفريق الميداني كشف الكلمات وتجنّب القنبلة السوداء!
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="rounded-3xl poster-card p-6 border-2 border-[#151B26] shadow-[6px_6px_0px_#151B26] flex flex-col justify-between">
                <div>
                  <h2 className="font-display text-2xl font-black text-[#151B26]">غرفة أونلاين 🌐</h2>
                  <p className="mt-1.5 text-xs font-semibold text-slate-600">خريطة القائد مشفّرة تلقائياً ولا تظهر للبقية.</p>
                  <input type="text" value={hostNameInput} onChange={(e) => setHostNameInput(e.target.value)} placeholder="اسمك..." className="mt-3 w-full rounded-xl border-2 border-[#151B26] bg-[#FAF6EE] px-3 py-2 text-xs font-bold" />
                </div>
                <button type="button" onClick={handleHostCreateOnline} className="btn-ink mt-5 w-full rounded-xl py-3 text-sm font-black">إنشاء غرفة أونلاين 🌐</button>
              </div>

              <div className="rounded-3xl poster-card p-6 border-2 border-[#151B26] shadow-[6px_6px_0px_#0D7C66] flex flex-col justify-between">
                <div>
                  <h2 className="font-display text-2xl font-black text-[#151B26]">انضم برمز 🔑</h2>
                  <p className="mt-1.5 text-xs font-semibold text-slate-600">أدخل الرمز المكون من ٦ حروف وانضم لفريقك.</p>
                </div>
                <button type="button" onClick={() => setJoinModalOpen(true)} className="btn-mint mt-5 w-full rounded-xl py-3 text-sm font-black">انضم برمز 🔑</button>
              </div>

              <div className="rounded-3xl poster-card p-6 border-2 border-[#151B26] shadow-[6px_6px_0px_#D6452D] flex flex-col justify-between">
                <div>
                  <h2 className="font-display text-2xl font-black text-[#151B26]">شاشة واحدة 📱</h2>
                  <p className="mt-1.5 text-xs font-semibold text-slate-600">زر خاص للقائد لإظهار/إخفاء الخريطة السرية بلمسة.</p>
                </div>
                <button type="button" onClick={handleHostCreateLocal} className="btn-coral mt-5 w-full rounded-xl py-3 text-sm font-black">لعب محلي 📱</button>
              </div>
            </div>
          </div>
        )}

        {/* LOBBY */}
        {viewPhase === 'lobby' && (
          <div className="rounded-3xl poster-card p-6 sm:p-8 space-y-5 animate-pop-in">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#151B26]/10 pb-4">
              <div>
                <h1 className="font-display text-2xl font-black text-[#151B26]">غرفة رادار الشفرة ({viewPlayers.length} / ١٢)</h1>
                <p className="text-xs font-bold text-slate-500 mt-1">حدد النمط (تعاوني للاعبَين+ أو فريقين) ثم عيّن قائد الشفرة</p>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={handleLeaveRoom} className="btn-ghost-arena rounded-xl px-4 py-2 text-xs font-black text-rose-700">خروج</button>
                {isHost && (
                  <button type="button" onClick={startRadarMatch} className="btn-mint rounded-xl px-5 py-2.5 text-xs sm:text-sm font-black inline-flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4" />
                    توليد شبكة الشفرة 🛰️
                  </button>
                )}
              </div>
            </div>

            {isHost && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border-2 border-[#151B26] bg-[#FAF6EE] p-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setCoopMode(false)}
                    className={`flex-1 rounded-xl border-2 border-[#151B26] py-2 text-xs font-black ${!coopMode ? 'bg-[#5B21B6] text-white' : 'bg-white text-[#151B26]'}`}
                  >
                    فريقان 🟢 ضد 🔴
                  </button>
                  <button
                    type="button"
                    onClick={() => setCoopMode(true)}
                    className={`flex-1 rounded-xl border-2 border-[#151B26] py-2 text-xs font-black ${coopMode ? 'bg-[#0D7C66] text-white' : 'bg-white text-[#151B26]'}`}
                  >
                    مهمة تعاونية (٢+) 🤝
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const clean = newLocalSeatName.trim();
                    if (!clean) return;
                    setPlayers((prev) => [
                      ...prev,
                      {
                        id: `rl-${Date.now()}`,
                        name: clean,
                        team: coopMode ? 1 : prev.length % 2 === 0 ? 1 : 2,
                        isLeader: false,
                        isOnline: false,
                      },
                    ]);
                    setNewLocalSeatName('');
                  }}
                  className="rounded-2xl border-2 border-[#151B26] bg-[#FAF6EE] p-4 flex gap-2"
                >
                  <input type="text" value={newLocalSeatName} onChange={(e) => setNewLocalSeatName(e.target.value)} placeholder="إضافة اسم..." className="flex-1 rounded-xl border-2 border-[#151B26] bg-white px-3 py-2 text-xs font-bold" />
                  <button type="submit" className="btn-ink rounded-xl px-4 py-2 text-xs font-black inline-flex items-center gap-1"><Plus className="h-3.5 w-3.5" />إضافة</button>
                </form>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {viewPlayers.map((p) => (
                <div key={p.id} className={`rounded-2xl border-2 border-[#151B26] p-3.5 flex items-center justify-between ${p.team === 1 || viewCoop ? 'bg-[#E6F7F2]' : 'bg-[#FDECE8]'}`}>
                  <div>
                    <div className="font-display text-sm font-black text-[#151B26]">{p.name}</div>
                    <div className="text-[10px] font-black text-slate-600">
                      {viewCoop ? 'فريق المهمة' : p.team === 1 ? 'الفريق الأخضر 🟢' : 'الفريق الأحمر 🔴'} · {p.isLeader ? '📡 قائد الشفرة' : '🔍 عميل ميداني'}
                    </div>
                  </div>
                  {isHost && (
                    <div className="flex items-center gap-1">
                      {!coopMode && (
                        <button
                          type="button"
                          onClick={() => setPlayers((prev) => prev.map((x) => (x.id === p.id ? { ...x, team: x.team === 1 ? 2 : 1 } : x)))}
                          className="rounded-lg border border-[#151B26] bg-white px-2 py-1 text-[10px] font-black text-[#151B26]"
                        >
                          تبديل فريق
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPlayers((prev) => prev.map((x) => (x.id === p.id ? { ...x, isLeader: !x.isLeader } : x)))}
                        className="rounded-lg border border-[#151B26] bg-white px-2 py-1 text-[10px] font-black text-[#5B21B6]"
                      >
                        {p.isLeader ? 'عميل' : 'اجعله قائد'}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* PLAYING & GAMEOVER */}
        {(viewPhase === 'playing' || viewPhase === 'gameover') && (
          <div className="space-y-5 animate-pop-in">
            {/* Score & Turn Status Header */}
            <div className="rounded-3xl border-2 border-[#151B26] bg-[#1B162A] p-5 text-white flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="rounded-xl bg-[#0D7C66] px-3.5 py-1.5 text-xs font-black">
                  🟢 متبقي للأخضر: {viewGreenLeft}
                </span>
                {!viewCoop ? (
                  <span className="rounded-xl bg-[#D6452D] px-3.5 py-1.5 text-xs font-black">
                    🔴 متبقي للأحمر: {viewRedLeft}
                  </span>
                ) : (
                  <span className="rounded-xl bg-[#F4C95D] px-3.5 py-1.5 text-xs font-black text-[#151B26]">
                    ⏳ المحاولات المتبقية: {viewCoopTurns}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {mySecretKeyMap && (
                  <button
                    type="button"
                    onClick={() => setShowLeaderOverlay((v) => !v)}
                    className="btn-lavender rounded-xl px-4 py-2 text-xs font-black inline-flex items-center gap-1.5"
                  >
                    {showLeaderOverlay ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    {showLeaderOverlay ? 'إخفاء خريطة القائد' : 'خريطة القائد السرية 📡'}
                  </button>
                )}
                {isHost && viewPhase === 'playing' && (
                  <button
                    type="button"
                    onClick={() => {
                      if (viewCoop) {
                        const nextT = turnsLeftCoop - 1;
                        setTurnsLeftCoop(nextT);
                        setActiveClue(null);
                        if (nextT <= 0) {
                          setWinnerText('⏳ انتهت الجولات!');
                          setPhase('gameover');
                        }
                      } else {
                        setCurrentTurnTeam(currentTurnTeam === 1 ? 2 : 1);
                        setActiveClue(null);
                      }
                    }}
                    className="btn-coral rounded-xl px-3.5 py-2 text-xs font-black"
                  >
                    إنهاء الدور ←
                  </button>
                )}
              </div>
            </div>

            {viewWinnerText && (
              <div className="rounded-3xl poster-card p-6 text-center space-y-4">
                <Trophy className="h-12 w-12 text-amber-500 mx-auto" />
                <h2 className="font-display text-2xl sm:text-3xl font-black text-[#151B26]">{viewWinnerText}</h2>
                <div className="flex justify-center gap-3">
                  {isHost && (
                    <button type="button" onClick={startRadarMatch} className="btn-mint rounded-xl px-5 py-2.5 text-sm font-black inline-flex items-center gap-1.5">
                      <RotateCcw className="h-4 w-4" />
                      شبكة كلمات جديدة
                    </button>
                  )}
                  <Link to="/arena" className="btn-ghost-arena rounded-xl px-5 py-2.5 text-sm font-black inline-flex items-center gap-1.5">
                    <ArrowRight className="h-4 w-4" />
                    ساحة الألعاب
                  </Link>
                </div>
              </div>
            )}

            {/* Active Clue Strip */}
            {viewPhase === 'playing' && (
              <div className="rounded-2xl poster-card p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-[#151B26]">
                  <Radio className="h-4 w-4 text-[#0D7C66]" />
                  {viewClue ? (
                    <span>
                      التلميح الحالي ({viewClue.sender}):{' '}
                      <strong className="rounded-lg bg-[#FEF3DC] border border-[#151B26] px-2.5 py-0.5 text-[#D6452D]">
                        «{viewClue.word} · {viewClue.count}»
                      </strong>
                    </span>
                  ) : (
                    <span>
                      دور {viewCoop ? 'الفريق التعاوني' : viewTurnTeam === 1 ? 'الفريق الأخضر 🟢' : 'الفريق الأحمر 🔴'} — بانتظار تلميح القائد...
                    </span>
                  )}
                </div>

                {(playMode === 'local' || myPlayer?.isLeader) && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const clean = clueWordInput.trim();
                      if (!clean) return;
                      setClueWordInput('');
                      if (playMode === 'local' || networkRole === 'host') {
                        setActiveClue({ word: clean, count: clueCountInput, sender: myPlayer?.name || 'القائد' });
                        playTone('buzzer');
                      } else {
                        channelRef.current?.send('RADAR_CLUE', { word: clean, count: clueCountInput }, 'guest');
                      }
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={clueWordInput}
                      onChange={(e) => setClueWordInput(e.target.value)}
                      placeholder="كلمة التلميح..."
                      className="w-36 rounded-xl border-2 border-[#151B26] bg-white px-3 py-1.5 text-xs font-bold"
                    />
                    <input
                      type="number"
                      min={1}
                      max={6}
                      value={clueCountInput}
                      onChange={(e) => setClueCountInput(Number(e.target.value))}
                      className="w-12 rounded-xl border-2 border-[#151B26] bg-white px-2 py-1.5 text-center text-xs font-black"
                    />
                    <button type="submit" className="btn-ink rounded-xl px-3.5 py-1.5 text-xs font-black inline-flex items-center gap-1">
                      <Send className="h-3.5 w-3.5" />
                      أرسل
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* 4x4 Word Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              {viewTiles.map((tile) => {
                const displayRole = tile.revealed
                  ? tile.revealedRole
                  : showLeaderOverlay && mySecretKeyMap
                    ? mySecretKeyMap[tile.idx]
                    : undefined;
                const cls = tileColorClass(displayRole, !tile.revealed && showLeaderOverlay);
                return (
                  <button
                    key={tile.idx}
                    type="button"
                    disabled={viewPhase !== 'playing' || tile.revealed}
                    onClick={() => {
                      if (playMode === 'local' || networkRole === 'host') {
                        tapWordTile(tile.idx, revealedFlags, secretKeyMap, coopMode, currentTurnTeam, turnsLeftCoop);
                      } else {
                        channelRef.current?.send('RADAR_TAP_TILE', { tileIdx: tile.idx }, 'guest');
                      }
                    }}
                    className={`rounded-2xl border-2 p-4 sm:p-5 text-center shadow-[4px_4px_0px_#151B26] transition-transform font-display text-lg sm:text-xl font-black ${cls}`}
                  >
                    <div>{tile.word}</div>
                    {displayRole === 'bomb' && <div className="text-[11px] font-black mt-1">💥 قنبلة</div>}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {joinModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#151B26]/70 p-4 backdrop-blur-sm">
          <form onSubmit={handleGuestJoinSubmit} className="w-full max-w-md rounded-3xl border-2 border-[#151B26] bg-white p-6 space-y-4 animate-pop-in">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-black text-[#151B26]">انضم لرادار الشفرة 🛰️</h2>
              <button type="button" onClick={() => setJoinModalOpen(false)}><X className="h-5 w-5" /></button>
            </div>
            <input type="text" value={joinCode} onChange={(e) => setJoinCode(e.target.value)} placeholder="A B C 2 3 4" className="w-full rounded-xl border-2 border-[#151B26] bg-[#FAF6EE] px-4 py-2.5 text-center font-mono text-base font-black uppercase" />
            <input type="text" value={joinName} onChange={(e) => setJoinName(e.target.value)} placeholder="اكتب اسمك هنا" className="w-full rounded-xl border-2 border-[#151B26] bg-[#FAF6EE] px-4 py-2.5 text-sm font-bold" />
            <button type="submit" className="btn-mint w-full rounded-xl py-3 text-sm font-black">دخول الغرفة 🌐</button>
          </form>
        </div>
      )}
    </div>
  );
};
