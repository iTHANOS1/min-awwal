import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Plus,
  Trash2,
  Send,
  Trophy,
  RotateCcw,
  ArrowRight,
  X,
  CheckCircle2,
  Sparkles,
  HelpCircle,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { RoomInviteBanner } from '../components/RoomInviteBanner';
import { WHO_AM_I_CARDS, type WhoAmICard } from '../data/newGamesData';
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

type WhoPhase = 'landing' | 'lobby' | 'playing' | 'gameover';

interface WhoPlayer {
  id: string;
  clientId?: string;
  name: string;
  score: number;
  isOnline: boolean;
  solved: boolean;
  publicJwk?: JsonWebKey | null;
  revealedCard?: WhoAmICard | null;
}

interface WhoMsg {
  id: string;
  sender: string;
  text: string;
}

interface WhoPublicState {
  roomCode: string;
  hostClientId: string;
  phase: WhoPhase;
  players: WhoPlayer[];
  chatFeed: WhoMsg[];
}

export const WhoAmIGamePage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, playTone, showToast } = useApp();

  const [tabClientId] = useState(() => getTabClientId('whoami'));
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

  const [phase, setPhase] = useState<WhoPhase>('landing');
  const [players, setPlayers] = useState<WhoPlayer[]>([]);
  const [hostNameInput, setHostNameInput] = useState(() => user?.name || 'المضيف');
  const [newLocalSeatName, setNewLocalSeatName] = useState('');

  // Private map on Host: playerId -> assigned WhoAmICard & 6 guess choices
  const [assignedCards, setAssignedCards] = useState<Record<string, WhoAmICard>>({});
  const [choicesByPlayer, setChoicesByPlayer] = useState<Record<string, string[]>>({});
  const [chatFeed, setChatFeed] = useState<WhoMsg[]>([]);
  const [msgInput, setMsgInput] = useState('');
  const [guessModalOpen, setGuessModalOpen] = useState(false);

  // Guest mirrors (only sees everyone else's cards + own 6 guess options!)
  const [guestPublic, setGuestPublic] = useState<WhoPublicState | null>(null);
  const [guestOtherCards, setGuestOtherCards] = useState<Record<string, WhoAmICard>>({});
  const [guestOwnOptions, setGuestOwnOptions] = useState<string[]>([]);
  const [localViewAsPlayerId, setLocalViewAsPlayerId] = useState<string | null>(null);

  const channelRef = useRef<RoomChannel | null>(null);
  const cryptoCtxRef = useRef<PeerCryptoContext | null>(null);
  const hostStateRef = useRef<any>({});
  const lastGuestRef = useRef<WhoPublicState | null>(null);
  const latestActionsRef = useRef<any>({});

  const isHost = playMode === 'local' || networkRole === 'host';
  const inviteUrl = buildInviteUrl('/games/whoami/play', roomCode, activeBroker);

  useEffect(() => {
    createPeerCryptoContext().then((ctx) => {
      cryptoCtxRef.current = ctx;
    });
  }, []);

  useEffect(() => {
    const { room, broker } = getRoomParamsFromLocation(searchParams);
    if (!room) {
      const savedLocal = loadTabState<any>('whoami_local_v1');
      if (savedLocal && savedLocal.phase && savedLocal.phase !== 'landing') {
        setPlayMode('local');
        setPhase(savedLocal.phase);
        setPlayers(savedLocal.players || []);
        setAssignedCards(savedLocal.assignedCards || {});
        setChoicesByPlayer(savedLocal.choicesByPlayer || {});
        setChatFeed(savedLocal.chatFeed || []);
      }
      return;
    }

    const savedHost = loadRoomSession<any>('whoami', room, 'host');
    if (savedHost && savedHost.hostClientId === tabClientId) {
      setPlayMode('online');
      setNetworkRole('host');
      setRoomCode(room);
      setActiveBroker(savedHost.broker || broker);
      setPhase(savedHost.phase || 'lobby');
      setPlayers(savedHost.players || []);
      setAssignedCards(savedHost.assignedCards || {});
      setChoicesByPlayer(savedHost.choicesByPlayer || {});
      setChatFeed(savedHost.chatFeed || []);
      return;
    }

    const savedGuest = loadRoomSession<{ name: string; broker?: BrokerId }>('whoami', room, 'guest');
    if (savedGuest) {
      const savedView = loadRoomSession<{
        guestPublic: WhoPublicState | null;
        guestOtherCards: Record<string, WhoAmICard>;
        guestOwnOptions: string[];
      }>('whoami', room, 'guest_view' as any);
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
        setGuestOtherCards(savedView.guestOtherCards || {});
        setGuestOwnOptions(savedView.guestOwnOptions || []);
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

  // Encrypt everyone else's cards + own 6 guess choices for a specific Guest (zero self-card leak!)
  const sendTailoredRosterToGuest = useCallback(
    async (
      targetPlayer: WhoPlayer,
      cardsMap: Record<string, WhoAmICard>,
      choicesMap: Record<string, string[]>
    ) => {
      if (!targetPlayer.isOnline || !targetPlayer.clientId || targetPlayer.clientId === tabClientId) return;
      const otherCards: Record<string, WhoAmICard> = {};
      Object.entries(cardsMap).forEach(([pid, card]) => {
        if (pid !== targetPlayer.id) otherCards[pid] = card;
      });
      const envelope = await encryptSecretPayload(
        {
          otherCards,
          ownOptions: choicesMap[targetPlayer.id] || [],
        },
        cryptoCtxRef.current,
        targetPlayer.publicJwk,
        `${roomCode}_${targetPlayer.clientId}`
      );
      channelRef.current?.send(
        'WHO_PRIVATE',
        { targetClientId: targetPlayer.clientId, envelope },
        'host'
      );
    },
    [roomCode, tabClientId]
  );

  const buildPublicState = useCallback((): WhoPublicState => {
    return {
      roomCode,
      hostClientId: tabClientId,
      phase,
      players: players.map((p) => ({
        ...p,
        revealedCard: phase === 'gameover' || p.solved ? assignedCards[p.id] || null : null,
      })),
      chatFeed: chatFeed.slice(-24),
    };
  }, [roomCode, tabClientId, phase, players, assignedCards, chatFeed]);

  const broadcastState = useCallback(() => {
    if (playMode !== 'online' || networkRole !== 'host') return;
    channelRef.current?.send('WHO_STATE', buildPublicState(), 'host');
    saveRoomSession('whoami', roomCode, 'host', {
      hostClientId: tabClientId,
      broker: activeBroker,
      phase,
      players,
      assignedCards,
      choicesByPlayer,
      chatFeed,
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
    assignedCards,
    choicesByPlayer,
    chatFeed,
  ]);

  useEffect(() => {
    if (playMode === 'online' && networkRole === 'host' && phase !== 'landing') {
      broadcastState();
    }
  }, [playMode, networkRole, phase, broadcastState]);

  useEffect(() => {
    if (playMode === 'local' && phase !== 'landing') {
      saveTabState('whoami_local_v1', {
        phase,
        players,
        assignedCards,
        choicesByPlayer,
        chatFeed,
      });
    }
  }, [playMode, phase, players, assignedCards, choicesByPlayer, chatFeed]);

  const handlePlayerGuess = useCallback(
    (guesser: WhoPlayer, pickedName: string, cardsMap: Record<string, WhoAmICard>, curPlayers: WhoPlayer[]) => {
      const truth = cardsMap[guesser.id]?.name;
      if (!truth) return;
      if (pickedName === truth) {
        const nextPlayers = curPlayers.map((p) =>
          p.id === guesser.id ? { ...p, solved: true, score: p.score + 1000 } : p
        );
        setPlayers(nextPlayers);
        setChatFeed((prev) => [
          ...prev,
          { id: `w-${Date.now()}`, sender: 'ساحة من أول', text: `🎉 اكتشف «${guesser.name}» شخصيته السرية (${truth}) وحصل على +١٠٠٠ نقطة!` },
        ]);
        playTone('win');
        if (nextPlayers.every((p) => p.solved)) {
          setPhase('gameover');
        }
      } else {
        setChatFeed((prev) => [
          ...prev,
          { id: `w-${Date.now()}`, sender: 'ساحة من أول', text: `❌ خَمّن «${guesser.name}» (${pickedName}) ولم يصِب الهدف بعد!` },
        ]);
        playTone('wrong');
      }
    },
    [playTone]
  );

  hostStateRef.current = {
    phase,
    players,
    assignedCards,
    choicesByPlayer,
  };

  latestActionsRef.current.broadcastNow = broadcastState;
  latestActionsRef.current.handleHostMessage = (env: { type: string; payload: any; senderId: string }) => {
    const st = hostStateRef.current;
    if (env.type === 'WHO_JOIN') {
      const { name, publicJwk } = env.payload as { name: string; publicJwk?: JsonWebKey | null };
      const cleanName = (name || 'لاعب').trim().slice(0, 22);
      const cur: WhoPlayer[] = st.players || [];
      const idx = cur.findIndex((p) => p.clientId === env.senderId);
      if (idx >= 0) {
        const updated = [...cur];
        updated[idx] = { ...updated[idx], name: cleanName, isOnline: true, publicJwk: publicJwk ?? updated[idx].publicJwk };
        setPlayers(updated);
        if (st.phase === 'playing') {
          sendTailoredRosterToGuest(updated[idx], st.assignedCards, st.choicesByPlayer);
        }
      } else if (cur.length < 12) {
        setPlayers([
          ...cur,
          { id: `wp-${env.senderId}`, clientId: env.senderId, name: cleanName, score: 0, isOnline: true, solved: false, publicJwk },
        ]);
        playTone('correct');
        showToast(`🪪 انضم «${cleanName}» للعبة مين أنا؟`, 'success');
      }
      return;
    }

    if (env.type === 'WHO_SYNC_REQ') {
      broadcastState();
      return;
    }

    if (env.type === 'WHO_CHAT' && st.phase === 'playing') {
      const { text } = env.payload as { text: string };
      const senderP = (st.players as WhoPlayer[]).find((p) => p.clientId === env.senderId);
      if (!senderP || !text?.trim()) return;
      setChatFeed((prev) => [...prev, { id: `m-${Date.now()}`, sender: senderP.name, text: text.trim() }]);
      playTone('click');
      return;
    }

    if (env.type === 'WHO_GUESS' && st.phase === 'playing') {
      const { pickedName } = env.payload as { pickedName: string };
      const senderP = (st.players as WhoPlayer[]).find((p) => p.clientId === env.senderId);
      if (!senderP || senderP.solved) return;
      handlePlayerGuess(senderP, pickedName, st.assignedCards, st.players);
    }
  };

  const isOnlineActive = playMode === 'online' && phase !== 'landing' && Boolean(roomCode);
  useEffect(() => {
    if (!isOnlineActive) return;
    channelRef.current?.close();
    const ch = connectRoomChannel({
      game: 'whoami',
      roomCode,
      role: networkRole,
      clientId: tabClientId,
      preferredBroker: activeBroker,
      onStatus: (st, br) => {
        setConnectionStatus(st);
        setActiveBroker(br);
        if (st === 'connected' && networkRole === 'guest') {
          const saved = loadRoomSession<{ name: string }>('whoami', roomCode, 'guest');
          if (saved) ch.send('WHO_JOIN', { name: saved.name, publicJwk: cryptoCtxRef.current?.publicJwk || null }, 'guest');
          else ch.send('WHO_SYNC_REQ', {}, 'guest');
        }
        if (st === 'connected' && networkRole === 'host') {
          latestActionsRef.current.broadcastNow?.();
        }
      },
      onMessage: async (env) => {
        if (networkRole === 'host') {
          latestActionsRef.current.handleHostMessage?.(env);
        } else if (env.type === 'WHO_STATE') {
          const incoming = env.payload as WhoPublicState;
          lastGuestRef.current = incoming;
          setGuestPublic(incoming);
          setGuestSynced(true);
        } else if (env.type === 'WHO_PRIVATE') {
          const { targetClientId, envelope } = env.payload as {
            targetClientId: string;
            envelope: EncryptedEnvelope;
          };
          if (targetClientId !== tabClientId) return;
          const dec = await decryptSecretPayload<{
            otherCards: Record<string, WhoAmICard>;
            ownOptions: string[];
          }>(envelope, cryptoCtxRef.current, `${roomCode}_${tabClientId}`);
          if (dec) {
            setGuestOtherCards(dec.otherCards || {});
            setGuestOwnOptions(dec.ownOptions || []);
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
      const saved = loadRoomSession<{ name: string }>('whoami', roomCode, 'guest');
      if (saved) {
        channelRef.current?.send('WHO_JOIN', { name: saved.name, publicJwk: cryptoCtxRef.current?.publicJwk || null }, 'guest');
      } else {
        channelRef.current?.send('WHO_SYNC_REQ', {}, 'guest');
      }
    }, 2500);
    return () => clearInterval(iv);
  }, [isOnlineActive, networkRole, guestSynced, connectionStatus, roomCode]);

  useEffect(() => {
    if (!isOnlineActive || networkRole !== 'guest' || !guestPublic) return;
    saveRoomSession('whoami', roomCode, 'guest_view' as any, { guestPublic, guestOtherCards, guestOwnOptions });
  }, [isOnlineActive, networkRole, roomCode, guestPublic, guestOtherCards, guestOwnOptions]);

  const handleHostCreateOnline = () => {
    playTone('click');
    clearTabState('whoami_local_v1');
    const code = generateRoomCode();
    const hName = (hostNameInput || user?.name || 'المضيف').trim();
    const initPlayers: WhoPlayer[] = [
      { id: `host-${tabClientId}`, clientId: tabClientId, name: hName, score: 0, isOnline: true, solved: false },
    ];
    saveRoomSession('whoami', code, 'host', { hostClientId: tabClientId, broker: 'e', phase: 'lobby', players: initPlayers });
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
    clearTabState('whoami_local_v1');
    saveRoomSession('whoami', cleanCode, 'guest', { name: cleanName, broker: joinBroker });
    setPlayMode('online');
    setNetworkRole('guest');
    setRoomCode(cleanCode);
    setActiveBroker(joinBroker);
    setGuestPublic(null);
    setGuestOtherCards({});
    setGuestSynced(false);
    setJoinModalOpen(false);
    setPhase('lobby');
    setSearchParams(joinBroker !== 'e' ? { room: cleanCode, b: joinBroker } : { room: cleanCode });
  };

  const handleLeaveRoom = () => {
    playTone('click');
    channelRef.current?.close();
    clearRoomSession('whoami', roomCode);
    clearRoomSession('whoami', roomCode, 'guest_view' as any);
    clearTabState('whoami_local_v1');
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
      { id: `wloc-${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, name: clean, score: 0, isOnline: false, solved: false },
    ]);
    setNewLocalSeatName('');
  };

  const dealIdentities = async () => {
    if (players.length < 2) {
      showToast('تحتاج لاعبين اثنين على الأقل للبدء!', 'warning');
      return;
    }
    const pool = [...WHO_AM_I_CARDS].sort(() => Math.random() - 0.5);
    const cardsMap: Record<string, WhoAmICard> = {};
    const choicesMap: Record<string, string[]> = {};

    players.forEach((p, idx) => {
      const assigned = pool[idx % pool.length];
      cardsMap[p.id] = assigned;
      const decoys = WHO_AM_I_CARDS.filter((c) => c.id !== assigned.id)
        .sort(() => Math.random() - 0.5)
        .slice(0, 5)
        .map((c) => c.name);
      choicesMap[p.id] = [assigned.name, ...decoys].sort(() => Math.random() - 0.5);
    });

    const resetP = players.map((p) => ({ ...p, solved: false, revealedCard: null }));
    setPlayers(resetP);
    setAssignedCards(cardsMap);
    setChoicesByPlayer(choicesMap);
    setChatFeed([{ id: `sys-${Date.now()}`, sender: 'ساحة من أول', text: '🪪 تم لصق البطاقات السرية! كل لاعب يرى بطاقة صاحبه ما عدا بطاقته.' }]);
    setLocalViewAsPlayerId(resetP[0]?.id || null);
    setGuessModalOpen(false);
    setPhase('playing');
    playTone('buzzer');

    if (playMode === 'online') {
      for (const p of resetP) {
        await sendTailoredRosterToGuest(p, cardsMap, choicesMap);
      }
    }
  };

  const viewPhase: WhoPhase =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.phase : phase;
  const viewPlayers: WhoPlayer[] =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.players : players;
  const viewChat =
    playMode === 'online' && networkRole === 'guest' && guestPublic ? guestPublic.chatFeed : chatFeed;

  const myPlayer =
    playMode === 'local'
      ? viewPlayers.find((p) => p.id === localViewAsPlayerId) || viewPlayers[0] || null
      : viewPlayers.find((p) => p.clientId === tabClientId) || null;

  const getVisibleCardFor = (p: WhoPlayer): WhoAmICard | null => {
    if (p.revealedCard) return p.revealedCard;
    if (myPlayer && p.id === myPlayer.id) return null; // NEVER show own card!
    if (playMode === 'online' && networkRole === 'guest') {
      return guestOtherCards[p.id] || null;
    }
    return assignedCards[p.id] || null;
  };

  const ownOptionsForGuess =
    playMode === 'online' && networkRole === 'guest'
      ? guestOwnOptions
      : myPlayer
        ? choicesByPlayer[myPlayer.id] || []
        : [];

  const sendWhoMsg = (txt: string) => {
    const clean = txt.trim();
    if (!clean) return;
    playTone('click');
    if (playMode === 'local' || networkRole === 'host') {
      setChatFeed((prev) => [...prev, { id: `m-${Date.now()}`, sender: myPlayer?.name || 'المضيف', text: clean }]);
    } else {
      channelRef.current?.send('WHO_CHAT', { text: clean }, 'guest');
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
            gameTitle="مين أنا؟ 🪪"
            status={connectionStatus}
            role={networkRole}
            onlineCount={Math.max(1, viewPlayers.filter((p) => p.isOnline).length)}
            compact={viewPhase !== 'lobby'}
            onSyncRequest={() => channelRef.current?.send('WHO_SYNC_REQ', {}, 'guest')}
            onCopySuccess={(msg) => showToast(msg, 'success')}
          />
        )}

        {/* LANDING */}
        {viewPhase === 'landing' && (
          <div className="space-y-8 animate-pop-in">
            <div className="text-center max-w-2xl mx-auto">
              <span className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#151B26] bg-[#C4EFE0] px-3.5 py-1 text-xs font-black text-[#0A6656]">
                بطاقة الجبهة أونلاين 🔐 · ٢–١٢ لاعباً
              </span>
              <h1 className="mt-3 font-display text-4xl sm:text-5xl font-black text-[#151B26]">
                مين أنا؟ 🪪
              </h1>
              <p className="mt-2.5 text-sm sm:text-base font-medium text-slate-600">
                ترى على شاشتك بطاقات كل أصدقائك السرية ما عدا بطاقتك! اسألهم (نعم / لا) لتكتشف شخصيتك قبل غيرك.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="rounded-3xl poster-card p-6 border-2 border-[#151B26] shadow-[6px_6px_0px_#0D7C66] flex flex-col justify-between">
                <div>
                  <h2 className="font-display text-2xl font-black text-[#151B26]">غرفة أونلاين 🌐</h2>
                  <p className="mt-1.5 text-xs font-semibold text-slate-600">توزيع مشفّر يخفي بطاقتك عن شاشاتك وحدك!</p>
                  <input type="text" value={hostNameInput} onChange={(e) => setHostNameInput(e.target.value)} placeholder="اسمك..." className="mt-3 w-full rounded-xl border-2 border-[#151B26] bg-[#FAF6EE] px-3 py-2 text-xs font-bold" />
                </div>
                <button type="button" onClick={handleHostCreateOnline} className="btn-mint mt-5 w-full rounded-xl py-3 text-sm font-black">إنشاء غرفة 🌐</button>
              </div>

              <div className="rounded-3xl poster-card p-6 border-2 border-[#151B26] shadow-[6px_6px_0px_#5B21B6] flex flex-col justify-between">
                <div>
                  <h2 className="font-display text-2xl font-black text-[#151B26]">انضم برمز 🔑</h2>
                  <p className="mt-1.5 text-xs font-semibold text-slate-600">أدخل الرمز المكون من ٦ خانات وانضم للطاولة فوراً.</p>
                </div>
                <button type="button" onClick={() => setJoinModalOpen(true)} className="btn-lavender mt-5 w-full rounded-xl py-3 text-sm font-black">انضم برمز 🔑</button>
              </div>

              <div className="rounded-3xl poster-card p-6 border-2 border-[#151B26] shadow-[6px_6px_0px_#D6452D] flex flex-col justify-between">
                <div>
                  <h2 className="font-display text-2xl font-black text-[#151B26]">جهاز واحد 📱</h2>
                  <p className="mt-1.5 text-xs font-semibold text-slate-600">اختر اسمك قبل النظر للشاشة لتشوف بطاقات غيرك فقط!</p>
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
              <h1 className="font-display text-2xl font-black text-[#151B26]">صالة «مين أنا؟» ({viewPlayers.length} / ١٢)</h1>
              <div className="flex items-center gap-2">
                <button type="button" onClick={handleLeaveRoom} className="btn-ghost-arena rounded-xl px-4 py-2 text-xs font-black text-rose-700">خروج</button>
                {isHost && (
                  <button type="button" onClick={dealIdentities} className="btn-mint rounded-xl px-5 py-2.5 text-xs sm:text-sm font-black inline-flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4" />
                    وزّع البطاقات وابدأ 🪪
                  </button>
                )}
              </div>
            </div>

            {isHost && (
              <form onSubmit={addLocalSeat} className="rounded-2xl border-2 border-[#151B26] bg-[#FAF6EE] p-4 flex gap-2">
                <input type="text" value={newLocalSeatName} onChange={(e) => setNewLocalSeatName(e.target.value)} placeholder="إضافة اسم لاعب..." className="flex-1 rounded-xl border-2 border-[#151B26] bg-white px-3 py-2 text-xs font-bold" />
                <button type="submit" className="btn-ink rounded-xl px-4 py-2 text-xs font-black inline-flex items-center gap-1"><Plus className="h-3.5 w-3.5" />إضافة</button>
              </form>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {viewPlayers.map((p) => (
                <div key={p.id} className="rounded-2xl border-2 border-[#151B26] bg-white p-3 text-center relative">
                  {isHost && p.clientId !== tabClientId && (
                    <button type="button" onClick={() => setPlayers((prev) => prev.filter((x) => x.id !== p.id))} className="absolute top-2 left-2 text-rose-600"><Trash2 className="h-3.5 w-3.5" /></button>
                  )}
                  <div className="font-display text-sm font-black text-[#151B26]">{p.name}</div>
                  <div className="text-[11px] font-bold text-[#0D7C66]">{p.score} نقطة</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* PLAYING */}
        {viewPhase === 'playing' && (
          <div className="space-y-6 animate-pop-in">
            {playMode === 'local' && (
              <div className="rounded-2xl border-2 border-[#151B26] bg-[#FEF3DC] p-3 flex flex-wrap items-center gap-2 text-xs font-black text-[#151B26]">
                <span>أشاهد الشاشة الآن بصفتي:</span>
                {viewPlayers.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setLocalViewAsPlayerId(p.id)}
                    className={`rounded-xl border border-[#151B26] px-3 py-1 transition ${
                      myPlayer?.id === p.id ? 'bg-[#151B26] text-white' : 'bg-white text-[#151B26]'
                    }`}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            )}

            {/* Player Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {viewPlayers.map((p) => {
                const isMe = myPlayer?.id === p.id;
                const card = getVisibleCardFor(p);
                return (
                  <div
                    key={p.id}
                    className={`rounded-3xl border-2 border-[#151B26] p-5 shadow-[5px_5px_0px_#151B26] text-center space-y-2 ${
                      p.solved ? 'bg-[#C4EFE0]' : isMe ? 'bg-[#1B162A] text-white' : 'bg-white text-[#151B26]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-black">
                      <span>{isMe ? `${p.name} (أنت)` : p.name}</span>
                      <span className="rounded-lg bg-[#5B21B6] px-2 py-0.5 text-white">{p.score}</span>
                    </div>
                    {card ? (
                      <div className="pt-2">
                        <span className="rounded-lg bg-[#FEF3DC] border border-[#151B26] px-2.5 py-0.5 text-[10px] font-black text-[#9A5609]">
                          {card.category}
                        </span>
                        <div className="mt-2 font-display text-xl font-black text-[#151B26]">{card.name}</div>
                        {p.solved && <div className="mt-1 text-xs font-black text-[#0D7C66]">✅ اكتشف نفسه!</div>}
                      </div>
                    ) : (
                      <div className="py-3 space-y-2">
                        <HelpCircle className="h-9 w-9 text-[#F4C95D] mx-auto" />
                        <div className="font-display text-lg font-black text-[#F4C95D]">بطاقتك مخفية عنك!</div>
                        {!p.solved && (
                          <button
                            type="button"
                            onClick={() => setGuessModalOpen(true)}
                            className="btn-coral rounded-xl px-4 py-2 text-xs font-black"
                          >
                            أظن إني عرفت نفسي! 🎯
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Live Question / Yes-No Bar */}
            <div className="rounded-3xl poster-card p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-display text-base font-black text-[#151B26]">الردود السريعة وسجل الأسئلة</div>
                <div className="flex flex-wrap gap-1.5">
                  {['نعم ✅', 'لا ❌', 'قريب جداً 🔥', 'أحياناً 🤷'].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => sendWhoMsg(r)}
                      className="rounded-xl border border-[#151B26] bg-white px-3 py-1 text-xs font-black text-[#151B26] hover:bg-[#E6F7F2]"
                    >
                      {r}
                    </button>
                  ))}
                  {isHost && (
                    <button type="button" onClick={() => setPhase('gameover')} className="btn-ghost-arena rounded-xl px-3 py-1 text-xs font-black text-[#D6452D]">
                      كشف جميع البطاقات
                    </button>
                  )}
                </div>
              </div>

              <div className="max-h-36 overflow-y-auto space-y-1.5 rounded-xl border border-[#151B26]/20 bg-[#FAF6EE] p-3">
                {viewChat.map((m) => (
                  <div key={m.id} className="text-xs font-bold text-[#151B26]">
                    <strong className="text-[#0D7C66]">{m.sender}: </strong>
                    <span>{m.text}</span>
                  </div>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendWhoMsg(msgInput);
                  setMsgInput('');
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={msgInput}
                  onChange={(e) => setMsgInput(e.target.value)}
                  placeholder="اسألهم: هل أنا إنسان حقيقي؟ هل أنا أكلة؟"
                  className="flex-1 rounded-xl border-2 border-[#151B26] bg-white px-3 py-2 text-xs font-bold"
                />
                <button type="submit" className="btn-ink rounded-xl px-4 py-2 text-xs font-black inline-flex items-center gap-1">
                  <Send className="h-3.5 w-3.5" />
                  إرسال
                </button>
              </form>
            </div>
          </div>
        )}

        {/* GAMEOVER */}
        {viewPhase === 'gameover' && (
          <div className="rounded-3xl poster-card p-8 text-center space-y-5 animate-pop-in">
            <Trophy className="h-14 w-14 text-amber-500 mx-auto" />
            <h1 className="font-display text-3xl font-black text-[#151B26]">نتائج جولة «مين أنا؟» 🎉</h1>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl mx-auto">
              {[...viewPlayers]
                .sort((a, b) => b.score - a.score)
                .map((p) => (
                  <div key={p.id} className="rounded-2xl border-2 border-[#151B26] bg-[#FAF6EE] p-4">
                    <div className="font-display text-base font-black text-[#151B26]">{p.name}</div>
                    <div className="text-xs font-bold text-[#0D7C66] mt-1">{p.revealedCard?.name || assignedCards[p.id]?.name}</div>
                    <div className="text-xs font-black text-[#5B21B6] mt-1">{p.score} نقطة</div>
                  </div>
                ))}
            </div>
            <div className="flex flex-wrap justify-center gap-3">
              {isHost && (
                <button type="button" onClick={dealIdentities} className="btn-mint rounded-xl px-6 py-3 text-sm font-black inline-flex items-center gap-2">
                  <RotateCcw className="h-4 w-4" />
                  بطاقات جديدة للجميع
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

      {/* Self Identity Guess Modal */}
      {guessModalOpen && myPlayer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#151B26]/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border-2 border-[#151B26] bg-white p-6 space-y-4 animate-pop-in">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-black text-[#151B26]">اختر شخصيتك السرية 🎯</h2>
              <button type="button" onClick={() => setGuessModalOpen(false)}><X className="h-5 w-5" /></button>
            </div>
            <div className="grid grid-cols-1 gap-2.5">
              {ownOptionsForGuess.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    setGuessModalOpen(false);
                    if (playMode === 'local' || networkRole === 'host') {
                      handlePlayerGuess(myPlayer, opt, assignedCards, players);
                    } else {
                      channelRef.current?.send('WHO_GUESS', { pickedName: opt }, 'guest');
                    }
                  }}
                  className="rounded-xl border-2 border-[#151B26] bg-[#FAF6EE] px-4 py-3 font-display text-base font-black text-[#151B26] hover:bg-[#C4EFE0] transition flex items-center justify-between"
                >
                  <span>{opt}</span>
                  <CheckCircle2 className="h-4 w-4 text-[#0D7C66]" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {joinModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#151B26]/70 p-4 backdrop-blur-sm">
          <form onSubmit={handleGuestJoinSubmit} className="w-full max-w-md rounded-3xl border-2 border-[#151B26] bg-white p-6 space-y-4 animate-pop-in">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-black text-[#151B26]">انضم للعبة مين أنا؟ 🪪</h2>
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
