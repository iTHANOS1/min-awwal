import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Users,
  KeyRound,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  Moon,
  Sun,
  Shield,
  Search,
  Skull,
  Vote,
  Trophy,
  X,
  ArrowLeft,
  Clock,
  Pause,
  Play,
  History,
  BookOpen,
  Crosshair,
  Sparkles,
  Crown,
  MicOff,
  Mic,
  Minus,
  Zap,
  Globe,
  Smartphone,
  Check,
  CheckCircle2,
  UserCheck,
  ShieldAlert,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { GulfAvatar } from '../components/GulfAvatar';
import { RoomInviteBanner } from '../components/RoomInviteBanner';
import {
  MAFIA_CHARACTERS,
  MAFIA_ROLE_INFO,
  MAFIA_MORNING_TWISTS,
  type MafiaCharacter,
  type MafiaRole,
  type MafiaMorningTwist,
} from '../data/mafiaData';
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

interface Player {
  id: string;
  name: string;
  character: MafiaCharacter;
  role: MafiaRole;
  alive: boolean;
  clientId?: string;
  isOnline?: boolean;
  publicJwk?: JsonWebKey | null;
  ready?: boolean;
}

interface PublicPlayerView {
  id: string;
  name: string;
  characterId: string;
  alive: boolean;
  clientId?: string;
  isOnline?: boolean;
  ready?: boolean;
  revealedRole?: MafiaRole;
}

interface MafiaPublicState {
  roomCode: string;
  hostClientId: string;
  hostPlayStyle: 'player' | 'moderator';
  phase: MafiaPhase;
  players: PublicPlayerView[];
  nightNumber: number;
  morningReport: string;
  activeTwist: MafiaMorningTwist | null;
  eventLog: string[];
  discussionSeconds: number;
  timerPaused: boolean;
  silencedId: string | null;
  mayorRevealed: boolean;
  mayorPlayerId: string | null;
  hunterContext: {
    hunterId: string;
    hunterName: string;
    nextPhaseAfterShot: 'morning' | 'night-mafia';
  } | null;
  winningTeam: 'citizens' | 'mafia' | 'jester' | null;
  jesterWinnerName: string;
  voteTallies: Record<string, number>;
  votedPlayerIds: string[];
  detectiveInspectedThisNight: boolean;
  settings: {
    mafiaCount: number;
    enableDoctor: boolean;
    enableDetective: boolean;
    enableHunter: boolean;
    enableMayor: boolean;
    enableSilencer: boolean;
    enableJester: boolean;
    enableMorningTwists: boolean;
    revealRoleOnExit: boolean;
    defaultDiscussionSec: number;
  };
}

interface MafiaPrivateSecret {
  playerId: string;
  role: MafiaRole;
  allies: { id: string; name: string; role: MafiaRole }[];
  detectiveResult: { targetId: string; targetName: string; isMafia: boolean } | null;
}

type MafiaPhase =
  | 'landing'
  | 'lobby'
  | 'reveal'
  | 'night-mafia'
  | 'night-silencer'
  | 'night-doctor'
  | 'night-detective'
  | 'morning'
  | 'voting'
  | 'hunter-shot'
  | 'gameover';

type PlayMode = 'local' | 'online';
type NetworkRole = 'host' | 'guest';

export const MafiaGamePage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, spendCredits, playTone, showToast } = useApp();

  const [tabClientId] = useState(() => getTabClientId('mafia'));
  const [playMode, setPlayMode] = useState<PlayMode>('local');
  const [networkRole, setNetworkRole] = useState<NetworkRole>('host');
  const [hostPlayStyle, setHostPlayStyle] = useState<'player' | 'moderator'>('player');
  const [hostJoinedName, setHostJoinedName] = useState(() => user?.name || '');
  const [hostJoinedChar, setHostJoinedChar] = useState<MafiaCharacter>(MAFIA_CHARACTERS[0]);
  const [showModSpoilers, setShowModSpoilers] = useState(false);

  const [phase, setPhase] = useState<MafiaPhase>('landing');
  const [roomCode, setRoomCode] = useState(() => generateRoomCode());
  const [activeBroker, setActiveBroker] = useState<BrokerId>('e');
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');
  const [rulesModalOpen, setRulesModalOpen] = useState(false);

  // Guest Join UI state
  const [joinModalOpen, setJoinModalOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joinBroker, setJoinBroker] = useState<BrokerId>('e');
  const [joinName, setJoinName] = useState(() => user?.name || '');
  const [joinChar, setJoinChar] = useState<MafiaCharacter>(MAFIA_CHARACTERS[4]);
  const [guestSynced, setGuestSynced] = useState(false);

  // Core Table State (Authoritative on Host or in Local Mode)
  const [players, setPlayers] = useState<Player[]>([]);
  const [newPlayerName, setNewPlayerName] = useState('');
  const [newPlayerChar, setNewPlayerChar] = useState<MafiaCharacter>(MAFIA_CHARACTERS[1]);

  // Role toggles + Rules
  const [mafiaCount, setMafiaCount] = useState(1);
  const [enableDoctor, setEnableDoctor] = useState(true);
  const [enableDetective, setEnableDetective] = useState(true);
  const [enableHunter, setEnableHunter] = useState(true);
  const [enableMayor, setEnableMayor] = useState(true);
  const [enableSilencer, setEnableSilencer] = useState(false);
  const [enableJester, setEnableJester] = useState(false);
  const [enableMorningTwists, setEnableMorningTwists] = useState(true);
  const [revealRoleOnExit, setRevealRoleOnExit] = useState(true);
  const [defaultDiscussionSec, setDefaultDiscussionSec] = useState(120);

  // Local Pass-and-play reveal index + Online private role card visibility
  const [revealIdx, setRevealIdx] = useState(0);
  const [roleVisible, setRoleVisible] = useState(false);

  // Night & Morning & Voting State
  const [nightNumber, setNightNumber] = useState(1);
  const [mafiaTargetId, setMafiaTargetId] = useState<string | null>(null);
  const [silencedId, setSilencedId] = useState<string | null>(null);
  const [doctorSaveId, setDoctorSaveId] = useState<string | null>(null);
  const [lastDoctorSaveId, setLastDoctorSaveId] = useState<string | null>(null);
  const [detectiveInspectId, setDetectiveInspectId] = useState<string | null>(null);
  const [morningReport, setMorningReport] = useState('');
  const [activeTwist, setActiveTwist] = useState<MafiaMorningTwist | null>(null);
  const [eventLog, setEventLog] = useState<string[]>([]);
  const [discussionSeconds, setDiscussionSeconds] = useState(120);
  const [timerPaused, setTimerPaused] = useState(false);
  const [voteSelectionId, setVoteSelectionId] = useState<string | null>(null);
  const [voteTallies, setVoteTallies] = useState<Record<string, number>>({});
  const [onlineVotesMap, setOnlineVotesMap] = useState<Record<string, string>>({}); // voterPlayerId -> targetPlayerId | 'skip'
  const [mayorRevealed, setMayorRevealed] = useState(false);

  // Hunter shot
  const [hunterContext, setHunterContext] = useState<{
    hunterId: string;
    hunterName: string;
    nextPhaseAfterShot: 'morning' | 'night-mafia';
  } | null>(null);
  const [hunterShotId, setHunterShotId] = useState<string | null>(null);

  const [winningTeam, setWinningTeam] = useState<'citizens' | 'mafia' | 'jester' | null>(null);
  const [jesterWinnerName, setJesterWinnerName] = useState<string>('');

  // Guest-side mirrored states
  const [guestPublicState, setGuestPublicState] = useState<MafiaPublicState | null>(null);
  const [guestSecret, setGuestSecret] = useState<MafiaPrivateSecret | null>(null);
  const [myRemotePickId, setMyRemotePickId] = useState<string | null>(null);
  const [myRemoteVoteSubmitted, setMyRemoteVoteSubmitted] = useState<string | null>(null);

  // Network & Crypto Refs
  const channelRef = useRef<RoomChannel | null>(null);
  const cryptoCtxRef = useRef<PeerCryptoContext | null>(null);
  const hostStateRef = useRef<any>(null);
  const lastGuestPublicRef = useRef<MafiaPublicState | null>(null);

  const isHost = playMode === 'local' || networkRole === 'host';
  const inviteUrl = buildInviteUrl('/games/mafia/play', roomCode, activeBroker);

  // Init ephemeral ECDH keypair once
  useEffect(() => {
    createPeerCryptoContext().then((ctx) => {
      cryptoCtxRef.current = ctx;
    });
  }, []);

  // Cleanup channel on unmount
  useEffect(() => {
    return () => {
      channelRef.current?.close();
      channelRef.current = null;
    };
  }, []);

  // Auto-detect `?room=CODE` in URL OR restore local session on page refresh
  useEffect(() => {
    const { room, broker } = getRoomParamsFromLocation(searchParams);
    if (!room) {
      const savedLocal = loadTabState<any>('mafia_local_v1');
      if (savedLocal && savedLocal.phase && savedLocal.phase !== 'landing') {
        setPlayMode('local');
        setNetworkRole('host');
        setPhase(savedLocal.phase);
        setPlayers(
          (savedLocal.players || []).map((p: any) => ({
            ...p,
            character:
              MAFIA_CHARACTERS.find((c) => c.id === p.characterId) || p.character || MAFIA_CHARACTERS[0],
          }))
        );
        setRevealIdx(savedLocal.revealIdx ?? 0);
        setRoleVisible(Boolean(savedLocal.roleVisible));
        setShowModSpoilers(Boolean(savedLocal.showModSpoilers));
        setNightNumber(savedLocal.nightNumber || 1);
        setMorningReport(savedLocal.morningReport || '');
        setActiveTwist(savedLocal.activeTwist || null);
        setEventLog(savedLocal.eventLog || []);
        setDiscussionSeconds(savedLocal.discussionSeconds ?? 120);
        setTimerPaused(Boolean(savedLocal.timerPaused));
        setMafiaTargetId(savedLocal.mafiaTargetId || null);
        setSilencedId(savedLocal.silencedId || null);
        setDoctorSaveId(savedLocal.doctorSaveId || null);
        setLastDoctorSaveId(savedLocal.lastDoctorSaveId || null);
        setDetectiveInspectId(savedLocal.detectiveInspectId || null);
        setMayorRevealed(Boolean(savedLocal.mayorRevealed));
        setHunterContext(savedLocal.hunterContext || null);
        setWinningTeam(savedLocal.winningTeam || null);
        setJesterWinnerName(savedLocal.jesterWinnerName || '');
        setVoteTallies(savedLocal.voteTallies || {});
        setVoteSelectionId(savedLocal.voteSelectionId || null);
        if (savedLocal.settings) {
          setMafiaCount(savedLocal.settings.mafiaCount ?? 1);
          setEnableDoctor(savedLocal.settings.enableDoctor ?? true);
          setEnableDetective(savedLocal.settings.enableDetective ?? true);
          setEnableHunter(savedLocal.settings.enableHunter ?? true);
          setEnableMayor(savedLocal.settings.enableMayor ?? true);
          setEnableSilencer(savedLocal.settings.enableSilencer ?? false);
          setEnableJester(savedLocal.settings.enableJester ?? false);
          setEnableMorningTwists(savedLocal.settings.enableMorningTwists ?? true);
          setRevealRoleOnExit(savedLocal.settings.revealRoleOnExit ?? true);
          setDefaultDiscussionSec(savedLocal.settings.defaultDiscussionSec ?? 120);
        }
      }
      return;
    }

    // 1. Did THIS tab host this room before a refresh?
    const savedHost = loadRoomSession<any>('mafia', room, 'host');
    if (savedHost && savedHost.hostClientId === tabClientId) {
      setPlayMode('online');
      setNetworkRole('host');
      setRoomCode(room);
      setActiveBroker(savedHost.broker || broker);
      setHostPlayStyle(savedHost.hostPlayStyle || 'player');
      setPlayers(
        (savedHost.players || []).map((p: any) => ({
          ...p,
          character:
            MAFIA_CHARACTERS.find((c) => c.id === p.characterId) || p.character || MAFIA_CHARACTERS[0],
        }))
      );
      setPhase(savedHost.phase || 'lobby');
      setRoleVisible(Boolean(savedHost.roleVisible));
      setShowModSpoilers(Boolean(savedHost.showModSpoilers));
      setNightNumber(savedHost.nightNumber || 1);
      setMorningReport(savedHost.morningReport || '');
      setActiveTwist(savedHost.activeTwist || null);
      setEventLog(savedHost.eventLog || []);
      setDiscussionSeconds(savedHost.discussionSeconds || 120);
      setTimerPaused(Boolean(savedHost.timerPaused));
      setMafiaTargetId(savedHost.mafiaTargetId || null);
      setSilencedId(savedHost.silencedId || null);
      setDoctorSaveId(savedHost.doctorSaveId || null);
      setLastDoctorSaveId(savedHost.lastDoctorSaveId || null);
      setDetectiveInspectId(savedHost.detectiveInspectId || null);
      setMayorRevealed(Boolean(savedHost.mayorRevealed));
      setHunterContext(savedHost.hunterContext || null);
      setWinningTeam(savedHost.winningTeam || null);
      setJesterWinnerName(savedHost.jesterWinnerName || '');
      setVoteTallies(savedHost.voteTallies || {});
      setOnlineVotesMap(savedHost.onlineVotesMap || {});
      setVoteSelectionId(savedHost.voteSelectionId || null);
      if (savedHost.settings) {
        setMafiaCount(savedHost.settings.mafiaCount ?? 1);
        setEnableDoctor(savedHost.settings.enableDoctor ?? true);
        setEnableDetective(savedHost.settings.enableDetective ?? true);
        setEnableHunter(savedHost.settings.enableHunter ?? true);
        setEnableMayor(savedHost.settings.enableMayor ?? true);
        setEnableSilencer(savedHost.settings.enableSilencer ?? false);
        setEnableJester(savedHost.settings.enableJester ?? false);
        setEnableMorningTwists(savedHost.settings.enableMorningTwists ?? true);
        setRevealRoleOnExit(savedHost.settings.revealRoleOnExit ?? true);
        setDefaultDiscussionSec(savedHost.settings.defaultDiscussionSec ?? 120);
      }
      return;
    }

    // 2. Did THIS tab join this room as a guest before a refresh?
    const savedGuest = loadRoomSession<{ name: string; characterId: string; broker?: BrokerId }>(
      'mafia',
      room,
      'guest'
    );
    if (savedGuest) {
      const ch = MAFIA_CHARACTERS.find((c) => c.id === savedGuest.characterId) || MAFIA_CHARACTERS[4];
      const savedGuestView = loadRoomSession<{
        guestPublicState: MafiaPublicState | null;
        guestSecret: MafiaPrivateSecret | null;
        roleVisible?: boolean;
      }>('mafia', room, 'guest_view' as any);
      setPlayMode('online');
      setNetworkRole('guest');
      setRoomCode(room);
      setActiveBroker(savedGuest.broker || broker);
      setJoinCode(room);
      setJoinName(savedGuest.name);
      setJoinChar(ch);
      setPhase('lobby');
      if (savedGuestView?.guestPublicState) {
        lastGuestPublicRef.current = savedGuestView.guestPublicState;
        setGuestPublicState(savedGuestView.guestPublicState);
        setGuestSecret(savedGuestView.guestSecret || null);
        setRoleVisible(Boolean(savedGuestView.roleVisible));
        setGuestSynced(true);
      }
      return;
    }

    // 3. New guest arriving via invite link -> open Join modal prefilled cleanly
    setRoomCode(room);
    setActiveBroker(broker);
    setJoinCode(room);
    setJoinBroker(broker);
    setJoinModalOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Build authoritative Public State payload on Host
  const buildPublicState = useCallback((): MafiaPublicState => {
    const publicPlayers: PublicPlayerView[] = players.map((p) => {
      const shouldReveal =
        phase === 'gameover' ||
        (!p.alive && revealRoleOnExit) ||
        (mayorRevealed && p.role === 'mayor');
      return {
        id: p.id,
        name: p.name,
        characterId: p.character.id,
        alive: p.alive,
        clientId: p.clientId,
        isOnline: p.isOnline,
        ready: p.ready,
        revealedRole: shouldReveal ? p.role : undefined,
      };
    });

    const mayorPlayer = players.find((p) => p.alive && p.role === 'mayor');

    return {
      roomCode,
      hostClientId: tabClientId,
      hostPlayStyle,
      phase,
      players: publicPlayers,
      nightNumber,
      morningReport,
      activeTwist,
      eventLog: eventLog.slice(0, 15),
      discussionSeconds,
      timerPaused,
      silencedId,
      mayorRevealed,
      mayorPlayerId: mayorPlayer ? mayorPlayer.id : null,
      hunterContext,
      winningTeam,
      jesterWinnerName,
      voteTallies,
      votedPlayerIds: Object.keys(onlineVotesMap),
      detectiveInspectedThisNight: Boolean(detectiveInspectId),
      settings: {
        mafiaCount,
        enableDoctor,
        enableDetective,
        enableHunter,
        enableMayor,
        enableSilencer,
        enableJester,
        enableMorningTwists,
        revealRoleOnExit,
        defaultDiscussionSec,
      },
    };
  }, [
    players,
    phase,
    revealRoleOnExit,
    mayorRevealed,
    roomCode,
    tabClientId,
    hostPlayStyle,
    nightNumber,
    morningReport,
    activeTwist,
    eventLog,
    discussionSeconds,
    timerPaused,
    silencedId,
    hunterContext,
    winningTeam,
    jesterWinnerName,
    voteTallies,
    onlineVotesMap,
    detectiveInspectId,
    mafiaCount,
    enableDoctor,
    enableDetective,
    enableHunter,
    enableMayor,
    enableSilencer,
    enableJester,
    enableMorningTwists,
    defaultDiscussionSec,
  ]);

  // Helper to push encrypted secret role & detective findings to a specific online guest
  const sendPrivateStateToGuest = useCallback(
    async (player: Player, targetPhase: MafiaPhase, targetDetectiveId: string | null, allPlayers: Player[]) => {
      if (!channelRef.current || !player.clientId || player.clientId === tabClientId) return;
      if (targetPhase === 'landing' || targetPhase === 'lobby') return;

      const allies =
        MAFIA_ROLE_INFO[player.role].team === 'mafia'
          ? allPlayers
              .filter((p) => p.id !== player.id && MAFIA_ROLE_INFO[p.role].team === 'mafia')
              .map((a) => ({ id: a.id, name: a.name, role: a.role }))
          : [];

      let detectiveResult: MafiaPrivateSecret['detectiveResult'] = null;
      if (player.role === 'detective' && targetPhase === 'night-detective' && targetDetectiveId) {
        const suspect = allPlayers.find((p) => p.id === targetDetectiveId);
        if (suspect) {
          detectiveResult = {
            targetId: suspect.id,
            targetName: suspect.name,
            isMafia: MAFIA_ROLE_INFO[suspect.role].team === 'mafia',
          };
        }
      }

      const secretPayload: MafiaPrivateSecret = {
        playerId: player.id,
        role: player.role,
        allies,
        detectiveResult,
      };

      const envelope = await encryptSecretPayload(
        secretPayload,
        cryptoCtxRef.current,
        player.publicJwk,
        `${roomCode}_${player.clientId}`
      );

      channelRef.current?.send(
        'MAFIA_PRIVATE',
        { targetClientId: player.clientId, envelope },
        'host'
      );
    },
    [tabClientId, roomCode]
  );

  // Sync Host state to sessionStorage and broadcast PUBLIC_STATE whenever meaningful state changes
  const broadcastFullState = useCallback(() => {
    if (playMode !== 'online' || networkRole !== 'host') return;
    const pub = buildPublicState();
    channelRef.current?.send('MAFIA_STATE', pub, 'host');
    saveRoomSession('mafia', roomCode, 'host', {
      hostClientId: tabClientId,
      broker: activeBroker,
      hostPlayStyle,
      phase,
      players: players.map((p) => ({ ...p, characterId: p.character.id })),
      nightNumber,
      morningReport,
      activeTwist,
      eventLog,
      discussionSeconds,
      timerPaused,
      mafiaTargetId,
      silencedId,
      doctorSaveId,
      lastDoctorSaveId,
      detectiveInspectId,
      mayorRevealed,
      hunterContext,
      winningTeam,
      jesterWinnerName,
      voteTallies,
      onlineVotesMap,
      voteSelectionId,
      roleVisible,
      showModSpoilers,
      settings: pub.settings,
    });
  }, [
    playMode,
    networkRole,
    buildPublicState,
    roomCode,
    tabClientId,
    activeBroker,
    hostPlayStyle,
    phase,
    players,
    nightNumber,
    morningReport,
    activeTwist,
    eventLog,
    discussionSeconds,
    timerPaused,
    mafiaTargetId,
    silencedId,
    doctorSaveId,
    lastDoctorSaveId,
    detectiveInspectId,
    mayorRevealed,
    hunterContext,
    winningTeam,
    jesterWinnerName,
    voteTallies,
    onlineVotesMap,
  ]);

  // Ref for immediate event handlers in WebSocket callbacks
  const latestActionsRef = useRef<any>({});

  // Connect WebSocket + BroadcastChannel when `playMode === 'online'` and `phase !== 'landing'`
  const isOnlineActive = playMode === 'online' && phase !== 'landing' && Boolean(roomCode);
  useEffect(() => {
    if (!isOnlineActive) return;

    channelRef.current?.close();
    const channel = connectRoomChannel({
      game: 'mafia',
      roomCode,
      role: networkRole,
      clientId: tabClientId,
      preferredBroker: activeBroker,
      onStatus: (st, br) => {
        setConnectionStatus(st);
        setActiveBroker(br);
        if (st === 'connected' && networkRole === 'guest') {
          const savedGuest = loadRoomSession<{ name: string; characterId: string }>(
            'mafia',
            roomCode,
            'guest'
          );
          if (savedGuest) {
            channel.send(
              'MAFIA_JOIN',
              {
                name: savedGuest.name,
                characterId: savedGuest.characterId,
                publicJwk: cryptoCtxRef.current?.publicJwk || null,
              },
              'guest'
            );
          } else {
            channel.send(
              'MAFIA_SYNC_REQ',
              { publicJwk: cryptoCtxRef.current?.publicJwk || null },
              'guest'
            );
          }
        }
        if (st === 'connected' && networkRole === 'host') {
          latestActionsRef.current.broadcastNow?.();
        }
      },
      onMessage: async (env) => {
        if (networkRole === 'host') {
          latestActionsRef.current.handleHostMessage?.(env);
        } else {
          if (env.type === 'MAFIA_STATE') {
            const pub = env.payload as MafiaPublicState;
            const prev = lastGuestPublicRef.current;
            lastGuestPublicRef.current = pub;
            setGuestPublicState(pub);
            setGuestSynced(true);
            if (prev?.phase !== pub.phase) {
              setMyRemotePickId(null);
              if (pub.phase === 'reveal') setRoleVisible(false);
              if (pub.phase !== 'voting') setMyRemoteVoteSubmitted(null);
              if (pub.phase === 'morning' || pub.phase === 'gameover') {
                playTone(pub.phase === 'gameover' ? 'win' : 'buzzer');
              }
            }
          } else if (env.type === 'MAFIA_PRIVATE') {
            const { targetClientId, envelope } = env.payload as {
              targetClientId: string;
              envelope: EncryptedEnvelope;
            };
            if (targetClientId !== tabClientId) return;
            const decrypted = await decryptSecretPayload<MafiaPrivateSecret>(
              envelope,
              cryptoCtxRef.current,
              `${roomCode}_${tabClientId}`
            );
            if (decrypted) {
              setGuestSecret(decrypted);
            }
          } else if (env.type === 'MAFIA_KICKED') {
            const { targetClientId } = env.payload as { targetClientId: string };
            if (targetClientId === tabClientId) {
              clearRoomSession('mafia', roomCode, 'guest');
              setGuestPublicState(null);
              setGuestSecret(null);
              setPlayMode('local');
              setPhase('landing');
              showToast('تمت إزالتك من الطاولة من قِبل المضيف.', 'warning');
            }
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
  }, [isOnlineActive, networkRole, roomCode]);

  // Auto-retry Guest Join/Sync every 2.5s until Host state arrives (helps manual code joins on slow/mobile links)
  useEffect(() => {
    if (!isOnlineActive || networkRole !== 'guest' || guestSynced || connectionStatus !== 'connected') {
      return;
    }
    const sendRetry = () => {
      const saved = loadRoomSession<{ name: string; characterId: string }>('mafia', roomCode, 'guest');
      if (saved) {
        channelRef.current?.send(
          'MAFIA_JOIN',
          {
            name: saved.name,
            characterId: saved.characterId,
            publicJwk: cryptoCtxRef.current?.publicJwk || null,
          },
          'guest'
        );
      } else {
        channelRef.current?.send(
          'MAFIA_SYNC_REQ',
          { publicJwk: cryptoCtxRef.current?.publicJwk || null },
          'guest'
        );
      }
    };
    const iv = setInterval(sendRetry, 2500);
    return () => clearInterval(iv);
  }, [isOnlineActive, networkRole, guestSynced, connectionStatus, roomCode]);

  // Persist Guest view snapshot for instant refresh recovery
  useEffect(() => {
    if (!isOnlineActive || networkRole !== 'guest' || !guestPublicState) return;
    saveRoomSession('mafia', roomCode, 'guest_view' as any, {
      guestPublicState,
      guestSecret,
      roleVisible,
    });
  }, [isOnlineActive, networkRole, roomCode, guestPublicState, guestSecret, roleVisible]);

  // Persist Local Mode game state on every step/phase/action so page refresh never resets to landing
  useEffect(() => {
    if (playMode !== 'local') return;
    if (phase === 'landing') return;
    saveTabState('mafia_local_v1', {
      phase,
      players: players.map((p) => ({ ...p, characterId: p.character.id })),
      revealIdx,
      roleVisible,
      showModSpoilers,
      nightNumber,
      morningReport,
      activeTwist,
      eventLog,
      discussionSeconds,
      timerPaused,
      mafiaTargetId,
      silencedId,
      doctorSaveId,
      lastDoctorSaveId,
      detectiveInspectId,
      mayorRevealed,
      hunterContext,
      winningTeam,
      jesterWinnerName,
      voteTallies,
      voteSelectionId,
      settings: {
        mafiaCount,
        enableDoctor,
        enableDetective,
        enableHunter,
        enableMayor,
        enableSilencer,
        enableJester,
        enableMorningTwists,
        revealRoleOnExit,
        defaultDiscussionSec,
      },
    });
  }, [
    playMode,
    phase,
    players,
    revealIdx,
    roleVisible,
    showModSpoilers,
    nightNumber,
    morningReport,
    activeTwist,
    eventLog,
    discussionSeconds,
    timerPaused,
    mafiaTargetId,
    silencedId,
    doctorSaveId,
    lastDoctorSaveId,
    detectiveInspectId,
    mayorRevealed,
    hunterContext,
    winningTeam,
    jesterWinnerName,
    voteTallies,
    voteSelectionId,
    mafiaCount,
    enableDoctor,
    enableDetective,
    enableHunter,
    enableMayor,
    enableSilencer,
    enableJester,
    enableMorningTwists,
    revealRoleOnExit,
    defaultDiscussionSec,
  ]);

  // Keep broadcast active whenever Host state updates
  useEffect(() => {
    if (playMode === 'online' && networkRole === 'host' && phase !== 'landing') {
      broadcastFullState();
    }
  }, [playMode, networkRole, phase, broadcastFullState]);

  // Discussion countdown on Host (and local mode)
  useEffect(() => {
    if (!isHost || phase !== 'voting' || timerPaused || discussionSeconds <= 0) return;
    const t = setTimeout(() => {
      setDiscussionSeconds((s) => {
        if (s <= 6 && s > 1) playTone('tick');
        return s - 1;
      });
    }, 1000);
    return () => clearTimeout(t);
  }, [isHost, phase, timerPaused, discussionSeconds, playTone]);

  // Broadcast countdown every 5s or low-time so guests stay closely synced without flooding MQTT
  useEffect(() => {
    if (playMode !== 'online' || networkRole !== 'host' || phase !== 'voting') return;
    if (discussionSeconds % 5 === 0 || discussionSeconds <= 10) {
      broadcastFullState();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [discussionSeconds]);

  const checkWinner = (currentPlayers: Player[]): 'citizens' | 'mafia' | null => {
    const aliveMafia = currentPlayers.filter(
      (p) => p.alive && MAFIA_ROLE_INFO[p.role].team === 'mafia'
    ).length;
    const aliveOthers = currentPlayers.filter(
      (p) => p.alive && MAFIA_ROLE_INFO[p.role].team !== 'mafia'
    ).length;
    if (aliveMafia === 0) return 'citizens';
    if (aliveMafia >= aliveOthers) return 'mafia';
    return null;
  };

  // ==================== HOST ACTIONS ====================

  const handleHostCreateOnline = () => {
    playTone('click');
    clearTabState('mafia_local_v1');
    const code = generateRoomCode();
    const hostName = (hostJoinedName || user?.name || 'المضيف').trim();
    const initialPlayers: Player[] = [
      {
        id: `host-${tabClientId}`,
        name: hostName,
        character: hostJoinedChar,
        role: 'citizen',
        alive: true,
        clientId: tabClientId,
        isOnline: true,
        ready: true,
      },
    ];
    saveRoomSession('mafia', code, 'host', {
      hostClientId: tabClientId,
      broker: 'e',
      hostPlayStyle: 'player',
      phase: 'lobby',
      players: initialPlayers.map((p) => ({ ...p, characterId: p.character.id })),
    });
    setPlayMode('online');
    setNetworkRole('host');
    setHostPlayStyle('player');
    setRoomCode(code);
    setActiveBroker('e');
    setJoinModalOpen(false);
    setPlayers(initialPlayers);
    setHostJoinedName(hostName);
    setPhase('lobby');
    setSearchParams({ room: code });
  };

  const handleHostCreateLocal = () => {
    playTone('click');
    setPlayMode('local');
    setNetworkRole('host');
    setRoomCode(generateRoomCode());
    setPlayers([]);
    setSearchParams({});
    setPhase('lobby');
  };

  const updateHostSeat = (playAsPlayer: boolean) => {
    playTone('click');
    const nextStyle = playAsPlayer ? 'player' : 'moderator';
    setHostPlayStyle(nextStyle);
    if (playAsPlayer) {
      setPlayers((prev) => {
        const exists = prev.some((p) => p.clientId === tabClientId);
        if (exists) return prev;
        return [
          {
            id: `host-${tabClientId}`,
            name: hostJoinedName.trim() || 'المضيف',
            character: hostJoinedChar,
            role: 'citizen',
            alive: true,
            clientId: tabClientId,
            isOnline: true,
            ready: true,
          },
          ...prev,
        ];
      });
    } else {
      setPlayers((prev) => prev.filter((p) => p.clientId !== tabClientId));
    }
  };

  const saveHostSelfIdentity = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = hostJoinedName.trim();
    if (!clean) return;
    playTone('correct');
    setPlayers((prev) => {
      const idx = prev.findIndex((p) => p.clientId === tabClientId);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], name: clean, character: hostJoinedChar };
        return next;
      }
      return [
        {
          id: `host-${tabClientId}`,
          name: clean,
          character: hostJoinedChar,
          role: 'citizen',
          alive: true,
          clientId: tabClientId,
          isOnline: true,
          ready: true,
        },
        ...prev,
      ];
    });
    showToast('تم حفظ اسمك وشخصيتك على الطاولة!', 'success');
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
    clearTabState('mafia_local_v1');
    saveRoomSession('mafia', cleanCode, 'guest', {
      name: cleanName,
      characterId: joinChar.id,
      broker: joinBroker,
    });

    setPlayMode('online');
    setNetworkRole('guest');
    setRoomCode(cleanCode);
    setActiveBroker(joinBroker);
    setGuestPublicState(null);
    setGuestSecret(null);
    setGuestSynced(false);
    setJoinModalOpen(false);
    setPhase('lobby');
    setSearchParams(joinBroker !== 'e' ? { room: cleanCode, b: joinBroker } : { room: cleanCode });

    // If channel already exists on same code, send join immediately
    channelRef.current?.send(
      'MAFIA_JOIN',
      {
        name: cleanName,
        characterId: joinChar.id,
        publicJwk: cryptoCtxRef.current?.publicJwk || null,
      },
      'guest'
    );
    showToast(`جاري الدخول لغرفة ${cleanCode} باسم «${cleanName}»...`, 'info');
  };

  const addLobbyPlayer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlayerName.trim()) return;
    if (players.length >= 16) {
      showToast('الحد الأقصى ١٦ لاعباً على الطاولة.', 'warning');
      return;
    }
    playTone('click');
    setPlayers((prev) => [
      ...prev,
      {
        id: `p-${Date.now()}`,
        name: newPlayerName.trim(),
        character: newPlayerChar,
        role: 'citizen',
        alive: true,
        isOnline: false,
      },
    ]);
    setNewPlayerName('');
    const nextIdx =
      (MAFIA_CHARACTERS.findIndex((c) => c.id === newPlayerChar.id) + 1) % MAFIA_CHARACTERS.length;
    setNewPlayerChar(MAFIA_CHARACTERS[nextIdx]);
  };

  const removeLobbyPlayer = (id: string) => {
    playTone('click');
    const target = players.find((p) => p.id === id);
    if (target?.clientId && playMode === 'online') {
      channelRef.current?.send('MAFIA_KICKED', { targetClientId: target.clientId }, 'host');
    }
    setPlayers((prev) => prev.filter((p) => p.id !== id));
  };

  const startGame = () => {
    if (players.length < 4) {
      showToast('تحتاج ٤ لاعبين على الأقل لبدء ليلة الشك.', 'warning');
      return;
    }
    const ok = spendCredits(1, 'ليلة الشك (المافيا)');
    if (!ok) return;

    const roles: MafiaRole[] = [];
    const safeMafia = Math.min(mafiaCount, Math.max(1, Math.floor((players.length - 1) / 2)));
    for (let i = 0; i < safeMafia; i++) roles.push('mafia');
    if (enableSilencer && players.length >= 5 && roles.length < players.length) roles.push('silencer');
    if (enableDoctor && roles.length < players.length) roles.push('doctor');
    if (enableDetective && roles.length < players.length) roles.push('detective');
    if (enableHunter && roles.length < players.length) roles.push('hunter');
    if (enableMayor && roles.length < players.length) roles.push('mayor');
    if (enableJester && roles.length < players.length) roles.push('jester');
    while (roles.length < players.length) roles.push('citizen');

    const shuffledRoles = roles.sort(() => Math.random() - 0.5);
    const assigned: Player[] = players.map((p, idx) => ({
      ...p,
      role: shuffledRoles[idx],
      alive: true,
      ready: !p.clientId, // local non-phone seats start ready; online seats tap "Ready"
    }));

    setPlayers(assigned);
    setRevealIdx(0);
    setRoleVisible(false);
    setNightNumber(1);
    setMafiaTargetId(null);
    setSilencedId(null);
    setDoctorSaveId(null);
    setLastDoctorSaveId(null);
    setDetectiveInspectId(null);
    setActiveTwist(null);
    setVoteTallies({});
    setOnlineVotesMap({});
    setVoteSelectionId(null);
    setMayorRevealed(false);
    setHunterContext(null);
    setHunterShotId(null);
    setEventLog([]);
    setTimerPaused(false);
    setWinningTeam(null);
    setJesterWinnerName('');
    setPhase('reveal');
    playTone('buzzer');

    if (playMode === 'online') {
      assigned.forEach((p) => {
        if (p.clientId && p.clientId !== tabClientId) {
          sendPrivateStateToGuest(p, 'reveal', null, assigned);
        }
      });
    }
  };

  const finishNightAndResolveMorning = (
    savedId: string | null,
    explicitMafiaTarget = mafiaTargetId,
    explicitSilencedId = silencedId
  ) => {
    let nextPlayers = [...players];
    let report = 'مرّت الليلة بهدوء ولم يخرج أحد!';
    let eliminatedHunter: Player | null = null;

    setLastDoctorSaveId(savedId);

    if (explicitMafiaTarget) {
      const target = players.find((p) => p.id === explicitMafiaTarget);
      if (explicitMafiaTarget === savedId && target) {
        report = `🛡️ تدخّل الطبيب بالوقت المناسب وأنقذ «${target.name}» من الهجوم! لم يخرج أحد الليلة.`;
        playTone('correct');
      } else if (target) {
        nextPlayers = players.map((p) => (p.id === explicitMafiaTarget ? { ...p, alive: false } : p));
        report = revealRoleOnExit
          ? `💀 استهدفت المافيا «${target.name}» (${MAFIA_ROLE_INFO[target.role].label}) خلال الليل وخرج من الطاولة!`
          : `💀 استهدفت المافيا «${target.name}» خلال الليل وخرج من الطاولة!`;
        playTone('wrong');
        if (target.role === 'hunter') {
          eliminatedHunter = target;
        }
      }
    }

    const silencedTarget =
      explicitSilencedId ? nextPlayers.find((p) => p.id === explicitSilencedId && p.alive) : null;
    if (silencedTarget) {
      report += `\n🤐 تم إسكات «${silencedTarget.name}» هذه الجولة — ممنوع ينطق بحرف طوال النقاش (بالإشارات فقط)!`;
    }

    const twist = enableMorningTwists
      ? MAFIA_MORNING_TWISTS[
          (nightNumber - 1 + Math.floor(Math.random() * MAFIA_MORNING_TWISTS.length)) %
            MAFIA_MORNING_TWISTS.length
        ]
      : null;
    setActiveTwist(twist);

    setPlayers(nextPlayers);
    setMorningReport(report);
    setEventLog((prev) => [`الليلة ${nightNumber}: ${report.replace(/\n/g, ' · ')}`, ...prev]);

    if (eliminatedHunter && nextPlayers.some((p) => p.alive)) {
      setHunterContext({
        hunterId: eliminatedHunter.id,
        hunterName: eliminatedHunter.name,
        nextPhaseAfterShot: 'morning',
      });
      setHunterShotId(null);
      setPhase('hunter-shot');
      return;
    }

    const w = checkWinner(nextPlayers);
    if (w) {
      setWinningTeam(w);
      setPhase('gameover');
      playTone('win');
    } else {
      setPhase('morning');
    }
  };

  const confirmMafiaKill = (overrideTargetId?: string) => {
    const chosen = overrideTargetId || mafiaTargetId;
    if (!chosen) return;
    setMafiaTargetId(chosen);
    playTone('click');
    const silencerAlive = players.some((p) => p.alive && p.role === 'silencer');
    const doctorAlive = players.some((p) => p.alive && p.role === 'doctor');
    const detectiveAlive = players.some((p) => p.alive && p.role === 'detective');
    if (silencerAlive) {
      setSilencedId(null);
      setPhase('night-silencer');
    } else if (doctorAlive) {
      setDoctorSaveId(null);
      setPhase('night-doctor');
    } else if (detectiveAlive) {
      setDetectiveInspectId(null);
      setPhase('night-detective');
    } else {
      finishNightAndResolveMorning(null, chosen, null);
    }
  };

  const confirmSilencerPick = (overrideTargetId?: string | null) => {
    const chosen = overrideTargetId === undefined ? silencedId : overrideTargetId;
    setSilencedId(chosen);
    playTone('click');
    const doctorAlive = players.some((p) => p.alive && p.role === 'doctor');
    const detectiveAlive = players.some((p) => p.alive && p.role === 'detective');
    if (doctorAlive) {
      setDoctorSaveId(null);
      setPhase('night-doctor');
    } else if (detectiveAlive) {
      setDetectiveInspectId(null);
      setPhase('night-detective');
    } else {
      finishNightAndResolveMorning(null, mafiaTargetId, chosen);
    }
  };

  const confirmDoctorSave = (overrideTargetId?: string) => {
    const chosen = overrideTargetId || doctorSaveId;
    setDoctorSaveId(chosen);
    playTone('click');
    const detectiveAlive = players.some((p) => p.alive && p.role === 'detective');
    if (detectiveAlive) {
      setDetectiveInspectId(null);
      setPhase('night-detective');
    } else {
      finishNightAndResolveMorning(chosen, mafiaTargetId, silencedId);
    }
  };

  const triggerDetectiveInspect = (suspectId: string) => {
    playTone('buzzer');
    setDetectiveInspectId(suspectId);
    if (playMode === 'online') {
      const det = players.find((p) => p.alive && p.role === 'detective');
      if (det && det.clientId && det.clientId !== tabClientId) {
        sendPrivateStateToGuest(det, 'night-detective', suspectId, players);
      }
    }
  };

  const startVotingPhase = () => {
    playTone('click');
    setDiscussionSeconds(activeTwist?.durationOverrideSec ?? defaultDiscussionSec);
    setTimerPaused(false);
    setVoteSelectionId(null);
    setVoteTallies({});
    setOnlineVotesMap({});
    setPhase('voting');
  };

  const confirmVoteOut = (skip = false) => {
    let nextPlayers = [...players];
    let votedTarget: Player | undefined;

    if (!skip && voteSelectionId) {
      votedTarget = players.find((p) => p.id === voteSelectionId);
      nextPlayers = players.map((p) => (p.id === voteSelectionId ? { ...p, alive: false } : p));
      if (votedTarget) {
        const roleRevealText = revealRoleOnExit
          ? ` (دوره: ${MAFIA_ROLE_INFO[votedTarget.role].label})`
          : ' (الدور مخفي)';
        const voteLog = `اليوم ${nightNumber}: خرج «${votedTarget.name}» بالتصويت${roleRevealText}`;
        setEventLog((prev) => [voteLog, ...prev]);

        if (votedTarget.role === 'jester') {
          setPlayers(nextPlayers);
          setVoteSelectionId(null);
          setVoteTallies({});
          setOnlineVotesMap({});
          setJesterWinnerName(votedTarget.name);
          setWinningTeam('jester');
          setPhase('gameover');
          playTone('win');
          showToast(`🃏 خدعكم «${votedTarget.name}» (المخادع) وفاز وحده فوراً!`, 'warning');
          return;
        }

        const isEvil = MAFIA_ROLE_INFO[votedTarget.role].team === 'mafia';
        showToast(
          revealRoleOnExit
            ? `خرج «${votedTarget.name}» بالتصويت — دوره الحقيقي: ${MAFIA_ROLE_INFO[votedTarget.role].label}!`
            : `خرج «${votedTarget.name}» بالتصويت (الدور يبقى سراً حتى نهاية الجولة)!`,
          isEvil ? 'success' : 'warning'
        );
      }
      playTone(votedTarget && MAFIA_ROLE_INFO[votedTarget.role].team === 'mafia' ? 'correct' : 'wrong');
    } else {
      setEventLog((prev) => [`اليوم ${nightNumber}: تم تخطي التصويت دون إخراج أحد.`, ...prev]);
      showToast('تم تخطي التصويت في هذا اليوم.', 'info');
      playTone('click');
    }

    setPlayers(nextPlayers);
    setVoteSelectionId(null);
    setVoteTallies({});
    setOnlineVotesMap({});
    setSilencedId(null);

    if (votedTarget?.role === 'hunter' && nextPlayers.some((p) => p.alive)) {
      setHunterContext({
        hunterId: votedTarget.id,
        hunterName: votedTarget.name,
        nextPhaseAfterShot: 'night-mafia',
      });
      setHunterShotId(null);
      setPhase('hunter-shot');
      return;
    }

    const w = checkWinner(nextPlayers);
    if (w) {
      setWinningTeam(w);
      setPhase('gameover');
      playTone('win');
    } else {
      setNightNumber((n) => n + 1);
      setMafiaTargetId(null);
      setDoctorSaveId(null);
      setDetectiveInspectId(null);
      setPhase('night-mafia');
    }
  };

  const confirmHunterShot = (overrideTargetId?: string) => {
    const shotId = overrideTargetId || hunterShotId;
    if (!shotId || !hunterContext) return;
    const victim = players.find((p) => p.id === shotId);
    const nextPlayers = players.map((p) => (p.id === shotId ? { ...p, alive: false } : p));
    setPlayers(nextPlayers);

    if (victim) {
      const roleNote = revealRoleOnExit ? ` (دوره: ${MAFIA_ROLE_INFO[victim.role].label})` : '';
      const msg = `🎯 أطلق الصياد «${hunterContext.hunterName}» طلقته الأخيرة على «${victim.name}»${roleNote}!`;
      setEventLog((prev) => [msg, ...prev]);
      setMorningReport((prev) => `${prev}\n${msg}`);
      showToast(msg, MAFIA_ROLE_INFO[victim.role].team === 'mafia' ? 'success' : 'warning');
      playTone(MAFIA_ROLE_INFO[victim.role].team === 'mafia' ? 'correct' : 'wrong');
    }

    const nextAfter = hunterContext.nextPhaseAfterShot;
    setHunterContext(null);
    setHunterShotId(null);

    const w = checkWinner(nextPlayers);
    if (w) {
      setWinningTeam(w);
      setPhase('gameover');
      playTone('win');
      return;
    }

    if (nextAfter === 'night-mafia') {
      setNightNumber((n) => n + 1);
      setMafiaTargetId(null);
      setDoctorSaveId(null);
      setDetectiveInspectId(null);
      setPhase('night-mafia');
    } else {
      setPhase('morning');
    }
  };

  const revealMayorPublicly = () => {
    const aliveMayor = players.find((p) => p.alive && p.role === 'mayor');
    if (!aliveMayor || mayorRevealed) return;
    playTone('buzzer');
    setMayorRevealed(true);
    setEventLog((prev) => [
      `👑 كشف «${aliveMayor.name}» هويته كعمدة الطاولة! صوته يُحسب بصوتين (×٢) في التصويت!`,
      ...prev,
    ]);
    // Recompute existing online votes in case Mayor already voted
    setVoteTallies(() => recomputeOnlineTallies(onlineVotesMap, players, true));
    showToast(`👑 «${aliveMayor.name}» هو العمدة! صوته يُحتسب الآن بصوتين (×٢)!`, 'success');
  };

  const recomputeOnlineTallies = (
    votesMap: Record<string, string>,
    currentPlayers: Player[],
    mayorIsRevealed: boolean
  ): Record<string, number> => {
    const tallies: Record<string, number> = {};
    for (const [voterId, targetId] of Object.entries(votesMap)) {
      if (targetId === 'skip') continue;
      const voter = currentPlayers.find((p) => p.id === voterId && p.alive);
      if (!voter) continue;
      const weight = mayorIsRevealed && voter.role === 'mayor' ? 2 : 1;
      tallies[targetId] = (tallies[targetId] ?? 0) + weight;
    }
    return tallies;
  };

  const applyPlayerVote = (voterId: string, targetId: string) => {
    playTone('click');
    const nextMap = { ...onlineVotesMap, [voterId]: targetId };
    setOnlineVotesMap(nextMap);
    const updatedTallies = recomputeOnlineTallies(nextMap, players, mayorRevealed);
    setVoteTallies(updatedTallies);

    let maxV = 0;
    let leaders: string[] = [];
    for (const p of players.filter((pl) => pl.alive)) {
      const v = updatedTallies[p.id] ?? 0;
      if (v > maxV) {
        maxV = v;
        leaders = [p.id];
      } else if (v === maxV && v > 0) {
        leaders.push(p.id);
      }
    }
    if (leaders.length === 1) setVoteSelectionId(leaders[0]);
    else if (maxV === 0) setVoteSelectionId(null);
  };

  const adjustPlayerVote = (playerId: string, delta: number) => {
    playTone('click');
    setVoteTallies((prev) => {
      const nextCount = Math.max(0, (prev[playerId] ?? 0) + delta);
      const updated = { ...prev, [playerId]: nextCount };
      let maxV = 0;
      let leaders: string[] = [];
      for (const p of players.filter((pl) => pl.alive)) {
        const v = updated[p.id] ?? 0;
        if (v > maxV) {
          maxV = v;
          leaders = [p.id];
        } else if (v === maxV && v > 0) {
          leaders.push(p.id);
        }
      }
      if (leaders.length === 1) setVoteSelectionId(leaders[0]);
      else if (maxV === 0) setVoteSelectionId(null);
      return updated;
    });
  };

  // Wire up inbound Host message handler via ref so MQTT callback always sees fresh state
  hostStateRef.current = {
    players,
    phase,
    detectiveInspectId,
    doctorSaveId,
    mafiaTargetId,
    silencedId,
    lastDoctorSaveId,
    mayorRevealed,
    onlineVotesMap,
  };

  latestActionsRef.current.broadcastNow = broadcastFullState;
  latestActionsRef.current.handleHostMessage = (env: { senderId: string; type: string; payload: any }) => {
    const st = hostStateRef.current;

    if (env.type === 'MAFIA_JOIN') {
      const { name, characterId, publicJwk } = env.payload as {
        name: string;
        characterId: string;
        publicJwk?: JsonWebKey | null;
      };
      const charObj = MAFIA_CHARACTERS.find((c) => c.id === characterId) || MAFIA_CHARACTERS[0];
      const existingPlayer = st.players.find((p: Player) => p.clientId === env.senderId);

      setPlayers((prev) => {
        const existingIdx = prev.findIndex((p) => p.clientId === env.senderId);
        let updatedList: Player[];
        if (existingIdx >= 0) {
          updatedList = [...prev];
          updatedList[existingIdx] = {
            ...updatedList[existingIdx],
            name,
            character: charObj,
            isOnline: true,
            publicJwk: publicJwk || updatedList[existingIdx].publicJwk,
          };
          // Re-send secret if game already started
          if (st.phase !== 'lobby' && st.phase !== 'landing') {
            sendPrivateStateToGuest(updatedList[existingIdx], st.phase, st.detectiveInspectId, updatedList);
          }
        } else if (st.phase !== 'lobby') {
          return prev;
        } else if (prev.length >= 16) {
          return prev;
        } else {
          const newP: Player = {
            id: `p-${env.senderId}`,
            name,
            character: charObj,
            role: 'citizen',
            alive: true,
            clientId: env.senderId,
            isOnline: true,
            publicJwk: publicJwk || null,
            ready: false,
          };
          updatedList = [...prev, newP];
        }
        return updatedList;
      });
      if (!existingPlayer && st.phase === 'lobby' && st.players.length < 16) {
        playTone('correct');
        showToast(`🟢 انضم «${name}» للطاولة أونلاين!`, 'success');
      }
      // Immediately send current public snapshot
      setTimeout(() => latestActionsRef.current.broadcastNow?.(), 60);
      return;
    }

    if (env.type === 'MAFIA_SYNC_REQ') {
      const { publicJwk } = (env.payload || {}) as { publicJwk?: JsonWebKey | null };
      const existing = st.players.find((p: Player) => p.clientId === env.senderId);
      if (existing) {
        if (publicJwk) {
          setPlayers((prev) =>
            prev.map((p) => (p.clientId === env.senderId ? { ...p, publicJwk, isOnline: true } : p))
          );
        }
        if (st.phase !== 'lobby' && st.phase !== 'landing') {
          sendPrivateStateToGuest(
            { ...existing, publicJwk: publicJwk || existing.publicJwk },
            st.phase,
            st.detectiveInspectId,
            st.players
          );
        }
      }
      latestActionsRef.current.broadcastNow?.();
      return;
    }

    const senderPlayer = st.players.find((p: Player) => p.clientId === env.senderId);
    if (!senderPlayer) return;

    if (env.type === 'MAFIA_READY' && st.phase === 'reveal') {
      playTone('click');
      setPlayers((prev) =>
        prev.map((p) => (p.id === senderPlayer.id ? { ...p, ready: true } : p))
      );
      return;
    }

    if (env.type === 'MAFIA_NIGHT_ACTION' && senderPlayer.alive) {
      const { action, targetId } = env.payload as { action: string; targetId?: string | null };
      const anyMafiaRoleAlive = st.players.some((p: Player) => p.alive && p.role === 'mafia');
      const isMafiaActor =
        senderPlayer.role === 'mafia' || (!anyMafiaRoleAlive && senderPlayer.role === 'silencer');

      if (action === 'mafia-kill' && st.phase === 'night-mafia' && isMafiaActor && targetId) {
        confirmMafiaKill(targetId);
      } else if (action === 'silencer-pick' && st.phase === 'night-silencer' && senderPlayer.role === 'silencer') {
        confirmSilencerPick(targetId ?? null);
      } else if (action === 'doctor-save' && st.phase === 'night-doctor' && senderPlayer.role === 'doctor' && targetId) {
        if (targetId !== st.lastDoctorSaveId) {
          confirmDoctorSave(targetId);
        }
      } else if (action === 'detective-inspect' && st.phase === 'night-detective' && senderPlayer.role === 'detective' && targetId) {
        if (!st.detectiveInspectId) triggerDetectiveInspect(targetId);
      } else if (action === 'detective-finish' && st.phase === 'night-detective' && senderPlayer.role === 'detective') {
        finishNightAndResolveMorning(st.doctorSaveId, st.mafiaTargetId, st.silencedId);
      } else if (action === 'mayor-reveal' && st.phase === 'voting' && senderPlayer.role === 'mayor') {
        revealMayorPublicly();
      } else if (action === 'cast-vote' && st.phase === 'voting' && targetId) {
        applyPlayerVote(senderPlayer.id, targetId);
      }
      return;
    }

    if (env.type === 'MAFIA_HUNTER_SHOT' && st.phase === 'hunter-shot' && senderPlayer.role === 'hunter') {
      const { targetId } = env.payload as { targetId: string };
      if (targetId) confirmHunterShot(targetId);
    }
  };

  // ==================== VIEW DERIVED STATE (Works for Local, Host, and Guest!) ====================

  const viewPublicPlayers: PublicPlayerView[] =
    networkRole === 'guest' && playMode === 'online'
      ? guestPublicState?.players || []
      : players.map((p) => ({
          id: p.id,
          name: p.name,
          characterId: p.character.id,
          alive: p.alive,
          clientId: p.clientId,
          isOnline: p.isOnline,
          ready: p.ready,
          revealedRole:
            phase === 'gameover' || (!p.alive && revealRoleOnExit) || (mayorRevealed && p.role === 'mayor')
              ? p.role
              : undefined,
        }));

  const viewPhase: MafiaPhase =
    networkRole === 'guest' && playMode === 'online' ? guestPublicState?.phase || phase : phase;
  const viewNightNumber =
    networkRole === 'guest' && playMode === 'online' ? guestPublicState?.nightNumber ?? 1 : nightNumber;
  const viewMorningReport =
    networkRole === 'guest' && playMode === 'online' ? guestPublicState?.morningReport ?? '' : morningReport;
  const viewTwist =
    networkRole === 'guest' && playMode === 'online' ? guestPublicState?.activeTwist ?? null : activeTwist;
  const viewEventLog =
    networkRole === 'guest' && playMode === 'online' ? guestPublicState?.eventLog ?? [] : eventLog;
  const viewDiscussionSeconds =
    networkRole === 'guest' && playMode === 'online'
      ? guestPublicState?.discussionSeconds ?? 120
      : discussionSeconds;
  const viewTimerPaused =
    networkRole === 'guest' && playMode === 'online' ? Boolean(guestPublicState?.timerPaused) : timerPaused;
  const viewSilencedId =
    networkRole === 'guest' && playMode === 'online' ? guestPublicState?.silencedId ?? null : silencedId;
  const viewMayorRevealed =
    networkRole === 'guest' && playMode === 'online'
      ? Boolean(guestPublicState?.mayorRevealed)
      : mayorRevealed;
  const viewHunterContext =
    networkRole === 'guest' && playMode === 'online'
      ? guestPublicState?.hunterContext ?? null
      : hunterContext;
  const viewWinningTeam =
    networkRole === 'guest' && playMode === 'online'
      ? guestPublicState?.winningTeam ?? null
      : winningTeam;
  const viewJesterWinnerName =
    networkRole === 'guest' && playMode === 'online'
      ? guestPublicState?.jesterWinnerName ?? ''
      : jesterWinnerName;
  const viewVoteTallies =
    networkRole === 'guest' && playMode === 'online' ? guestPublicState?.voteTallies ?? {} : voteTallies;
  const viewVotedPlayerIds =
    networkRole === 'guest' && playMode === 'online'
      ? guestPublicState?.votedPlayerIds ?? []
      : Object.keys(onlineVotesMap);
  const viewRevealOnExit =
    networkRole === 'guest' && playMode === 'online'
      ? guestPublicState?.settings?.revealRoleOnExit ?? true
      : revealRoleOnExit;

  // Identity of "Me" (Host playing on own screen, or Online Guest)
  const myPublicPlayer = viewPublicPlayers.find((p) => p.clientId === tabClientId) || null;
  const myHostFullPlayer = isHost ? players.find((p) => p.clientId === tabClientId) || null : null;

  const mySecretRole: MafiaRole | null =
    playMode === 'online'
      ? networkRole === 'guest'
        ? guestSecret?.role || null
        : myHostFullPlayer?.role || null
      : null;

  const myAllies =
    playMode === 'online'
      ? networkRole === 'guest'
        ? guestSecret?.allies || []
        : myHostFullPlayer && MAFIA_ROLE_INFO[myHostFullPlayer.role].team === 'mafia'
        ? players
            .filter((p) => p.id !== myHostFullPlayer.id && MAFIA_ROLE_INFO[p.role].team === 'mafia')
            .map((a) => ({ id: a.id, name: a.name, role: a.role }))
        : []
      : [];

  const myDetectiveResult =
    playMode === 'online'
      ? networkRole === 'guest'
        ? guestSecret?.detectiveResult || null
        : myHostFullPlayer?.role === 'detective' && detectiveInspectId
        ? (() => {
            const t = players.find((p) => p.id === detectiveInspectId);
            return t
              ? {
                  targetId: t.id,
                  targetName: t.name,
                  isMafia: MAFIA_ROLE_INFO[t.role].team === 'mafia',
                }
              : null;
          })()
        : null
      : null;

  const alivePublicPlayers = viewPublicPlayers.filter((p) => p.alive);
  const eliminatedPublicPlayers = viewPublicPlayers.filter((p) => !p.alive);
  const silencedAlivePlayer = viewSilencedId
    ? alivePublicPlayers.find((p) => p.id === viewSilencedId)
    : null;
  const onlineConnectedCount = Math.max(
    1,
    viewPublicPlayers.filter((p) => p.isOnline).length + (networkRole === 'host' && hostPlayStyle === 'moderator' ? 1 : 0)
  );

  const isNightPhase =
    viewPhase === 'night-mafia' ||
    viewPhase === 'night-silencer' ||
    viewPhase === 'night-doctor' ||
    viewPhase === 'night-detective';

  const maxVoteCount = Math.max(0, ...alivePublicPlayers.map((p) => viewVoteTallies[p.id] ?? 0));
  const voteLeaders =
    maxVoteCount > 0 ? alivePublicPlayers.filter((p) => (viewVoteTallies[p.id] ?? 0) === maxVoteCount) : [];
  const totalVotesCast = alivePublicPlayers.reduce((s, p) => s + (viewVoteTallies[p.id] ?? 0), 0);

  // Guest action dispatch helpers
  const sendGuestAction = (action: string, targetId?: string | null) => {
    playTone('click');
    if (networkRole === 'guest') {
      channelRef.current?.send('MAFIA_NIGHT_ACTION', { action, targetId }, 'guest');
    } else if (myHostFullPlayer) {
      // Host playing on own screen uses direct host handlers
      if (action === 'mafia-kill' && targetId) confirmMafiaKill(targetId);
      else if (action === 'silencer-pick') confirmSilencerPick(targetId ?? null);
      else if (action === 'doctor-save' && targetId) confirmDoctorSave(targetId);
      else if (action === 'detective-inspect' && targetId) triggerDetectiveInspect(targetId);
      else if (action === 'detective-finish') finishNightAndResolveMorning(doctorSaveId);
      else if (action === 'mayor-reveal') revealMayorPublicly();
      else if (action === 'cast-vote' && targetId) applyPlayerVote(myHostFullPlayer.id, targetId);
    }
  };

  const toggleReadyRevealOnline = () => {
    playTone('correct');
    if (networkRole === 'guest') {
      channelRef.current?.send('MAFIA_READY', {}, 'guest');
    } else if (myHostFullPlayer) {
      setPlayers((prev) =>
        prev.map((p) => (p.id === myHostFullPlayer.id ? { ...p, ready: true } : p))
      );
    }
    showToast('تم تأكيد جاهزيتك لبدء الليل!', 'success');
  };

  // Can Host locally control the current night actor (e.g., Local mode, Moderator mode, or assigned player is a local non-phone seat)?
  const currentNightRoleNeeded: MafiaRole | null =
    viewPhase === 'night-mafia'
      ? 'mafia'
      : viewPhase === 'night-silencer'
      ? 'silencer'
      : viewPhase === 'night-doctor'
      ? 'doctor'
      : viewPhase === 'night-detective'
      ? 'detective'
      : null;

  const isLocalRoleHolder = (roleNeeded: MafiaRole | null): boolean => {
    if (!roleNeeded || !isHost) return false;
    const holders = players.filter((p) => p.alive && p.role === roleNeeded);
    return holders.some((h) => !h.clientId); // if at least one holder has no device, host assists
  };

  const canActInCurrentNight = (roleNeeded: MafiaRole): boolean => {
    if (playMode === 'local') return true;
    if (networkRole === 'host' && hostPlayStyle === 'moderator') return true;
    if (myPublicPlayer?.alive && mySecretRole === roleNeeded) return true;
    if (
      roleNeeded === 'mafia' &&
      myPublicPlayer?.alive &&
      mySecretRole === 'silencer' &&
      !alivePublicPlayers.some((p) => p.revealedRole === 'mafia')
    ) {
      // Check if guest allies list has no other living mafia
      const livingAllies = myAllies.filter((a) => alivePublicPlayers.some((p) => p.id === a.id && a.role === 'mafia'));
      if (livingAllies.length === 0) return true;
    }
    return false;
  };

  const getCharById = (id: string) => MAFIA_CHARACTERS.find((c) => c.id === id) || MAFIA_CHARACTERS[0];

  const handleLeaveOnlineRoom = () => {
    playTone('click');
    channelRef.current?.close();
    clearRoomSession('mafia', roomCode);
    clearRoomSession('mafia', roomCode, 'guest_view' as any);
    clearTabState('mafia_local_v1');
    setGuestPublicState(null);
    setGuestSecret(null);
    setPlayMode('local');
    setNetworkRole('host');
    setSearchParams({});
    setPhase('landing');
  };

  const readyCount = viewPublicPlayers.filter((p) => p.ready).length;

  return (
    <div className={`min-h-screen flex flex-col transition-colors duration-300 ${isNightPhase ? 'bg-[#121826]' : ''}`}>
      <Navbar variant="game" />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 py-8">
        {/* Global Online Room Invite Bar when in Online Multiplayer Mode */}
        {playMode === 'online' && viewPhase !== 'landing' && (
          <RoomInviteBanner
            roomCode={roomCode}
            inviteUrl={inviteUrl}
            gameTitle="ليلة الشك (المافيا)"
            status={connectionStatus}
            role={networkRole}
            onlineCount={onlineConnectedCount}
            compact={viewPhase !== 'lobby'}
            onSyncRequest={() =>
              channelRef.current?.send(
                'MAFIA_SYNC_REQ',
                { publicJwk: cryptoCtxRef.current?.publicJwk || null },
                'guest'
              )
            }
            onCopySuccess={(msg) => showToast(msg, 'success')}
          />
        )}

        {/* Waiting overlay if Guest joined via URL and waiting for Host state */}
        {playMode === 'online' && networkRole === 'guest' && !guestSynced && (
          <div className="mb-6 rounded-3xl poster-card p-8 text-center animate-pop-in">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-[#151B26] bg-[#E6F7F2] text-[#0D7C66]">
              <Globe className="h-7 w-7 animate-spin" />
            </div>
            <h2 className="mt-4 font-display text-2xl font-black text-[#151B26]">
              جاري الاتصال بغرفة المافيا ({roomCode})...
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm font-bold text-slate-600">
              يتم الآن مزامنة اللاعبين والطاولة مع جهاز المضيف عبر الرابط المباشر.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  const saved = loadRoomSession<{ name: string; characterId: string }>(
                    'mafia',
                    roomCode,
                    'guest'
                  );
                  if (saved) {
                    channelRef.current?.send(
                      'MAFIA_JOIN',
                      {
                        name: saved.name,
                        characterId: saved.characterId,
                        publicJwk: cryptoCtxRef.current?.publicJwk || null,
                      },
                      'guest'
                    );
                  } else {
                    channelRef.current?.send(
                      'MAFIA_SYNC_REQ',
                      { publicJwk: cryptoCtxRef.current?.publicJwk || null },
                      'guest'
                    );
                  }
                  showToast('تم إرسال طلب مزامنة للمضيف...', 'info');
                }}
                className="btn-mint rounded-xl px-5 py-2.5 text-xs font-black"
              >
                إعادة محاولة المزامنة
              </button>
              <button
                type="button"
                onClick={handleLeaveOnlineRoom}
                className="btn-ghost-arena rounded-xl px-5 py-2.5 text-xs font-black"
              >
                الرجوع للبداية
              </button>
            </div>
          </div>
        )}

        {/* ================= 1. LANDING ================= */}
        {viewPhase === 'landing' && (
          <div className="max-w-5xl mx-auto">
            <div className="text-center mb-9">
              <span className="inline-flex items-center gap-1.5 rounded-lg border-[1.5px] border-[#151B26] bg-[#C4EFE0] px-3.5 py-1 text-xs font-black text-[#0A6656]">
                <Globe className="h-3.5 w-3.5" />
                🌐 يدعم اللعب الجماعي أونلاين عبر الرابط (ملتي بلاير) + اللعب المحلي
              </span>
              <h1 className="mt-3 font-display text-4xl sm:text-5xl font-black text-[#151B26]">
                ليلة الشك <span className="text-[#D6452D]">(المافيا)</span>
              </h1>
              <p className="mt-2 text-sm font-medium text-slate-600 max-w-2xl mx-auto">
                افتح غرفة ملتي بلاير وشارك الرابط المباشر مع أصدقائك ليلعب كل شخص من جواله بأدوار مشفرة سرية وتصويت حي، أو العبوا محلياً على جهاز واحد!
              </p>
              <button
                type="button"
                onClick={() => setRulesModalOpen(true)}
                className="mt-4 btn-ghost-arena inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black"
              >
                <BookOpen className="h-4 w-4 text-[#0D7C66]" />
                دليل الأدوار والقوانين الكاملة
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {/* Online Host */}
              <div className="rounded-3xl poster-card poster-card-hover p-6 flex flex-col justify-between border-2 border-[#0D7C66]">
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl border-[1.5px] border-[#151B26] bg-[#0D7C66] text-white">
                      <Globe className="h-6 w-6" />
                    </div>
                    <span className="rounded-lg bg-[#E6F7F2] border border-[#0D7C66] px-2.5 py-0.5 text-[10px] font-black text-[#0A6656]">
                      ملتي بلاير عبر الرابط 🌐
                    </span>
                  </div>
                  <h2 className="mt-5 font-display text-2xl font-black text-[#151B26]">
                    افتح غرفة أونلاين (مضيف)
                  </h2>
                  <p className="mt-2 text-xs sm:text-sm font-medium leading-relaxed text-slate-600">
                    أنشئ غرفة حية برمز ورابط دعوة مباشر؛ يدخل كل صديق من جواله ويستلم دوره المشفر بسريّة وتصوّتون معاً في نفس الوقت!
                  </p>
                </div>
                <div className="mt-6">
                  <button
                    type="button"
                    onClick={handleHostCreateOnline}
                    className="btn-mint w-full rounded-xl py-3.5 text-sm font-black"
                  >
                    إنشاء غرفة أونلاين بالرابط 🌐
                  </button>
                  <p className="mt-2 text-center text-[11px] font-bold text-slate-500">
                    يعمل مباشرة على جميع الجوالات والمتصفحات
                  </p>
                </div>
              </div>

              {/* Online Guest Join */}
              <div className="rounded-3xl poster-card poster-card-hover p-6 flex flex-col justify-between">
                <div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl border-[1.5px] border-[#151B26] bg-[#D6452D] text-white">
                    <KeyRound className="h-6 w-6" />
                  </div>
                  <h2 className="mt-5 font-display text-2xl font-black text-[#151B26]">
                    انضم لغرفة أونلاين برمز
                  </h2>
                  <p className="mt-2 text-xs sm:text-sm font-medium leading-relaxed text-slate-600">
                    وصلك رابط دعوة أو رمز غرفة من المضيف؟ اكتب الرمز واختر اسمك وشخصيتك الخليجية وادخل الطاولة فوراً من جوالك!
                  </p>
                </div>
                <div className="mt-6">
                  <button
                    type="button"
                    onClick={() => {
                      playTone('click');
                      setJoinModalOpen(true);
                    }}
                    className="btn-coral w-full rounded-xl py-3.5 text-sm font-black"
                  >
                    انضم لغرفة برمز المضيف 🔑
                  </button>
                  <p className="mt-2 text-center text-[11px] font-bold text-slate-500">
                    مجاني للضيوف وبدون تسجيل حساب
                  </p>
                </div>
              </div>

              {/* Local Diwaniya Pass & Play */}
              <div className="rounded-3xl poster-card poster-card-hover p-6 flex flex-col justify-between">
                <div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl border-[1.5px] border-[#151B26] bg-[#7C3AED] text-white">
                    <Smartphone className="h-6 w-6" />
                  </div>
                  <h2 className="mt-5 font-display text-2xl font-black text-[#151B26]">
                    طاولة محلية (جهاز واحد)
                  </h2>
                  <p className="mt-2 text-xs sm:text-sm font-medium leading-relaxed text-slate-600">
                    في نفس الغرفة أو الاستراحة؟ أضف أسماء أصدقائك على شاشة واحدة ومرّر الجوال لكشف الأدوار وإدارة السهرة.
                  </p>
                </div>
                <div className="mt-6">
                  <button
                    type="button"
                    onClick={handleHostCreateLocal}
                    className="btn-lavender w-full rounded-xl py-3.5 text-sm font-black"
                  >
                    ابدأ طاولة على نفس الجهاز 📱
                  </button>
                  <p className="mt-2 text-center text-[11px] font-bold text-slate-500">
                    لا يتطلب اتصال بقية اللاعبين بالإنترنت
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= 2. LOBBY ================= */}
        {viewPhase === 'lobby' && (isHost || guestSynced) && (
          <div className="space-y-6 mt-5">
            {isHost ? (
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl poster-card p-5">
                <div>
                  <div className="text-xs font-bold text-slate-500">
                    {playMode === 'online'
                      ? 'صالة الغرفة المباشرة (يظهر كل من ينضم عبر الرابط فوراً)'
                      : 'طاولة محلية على نفس الجهاز'}
                  </div>
                  <div className="mt-1 text-base font-black text-[#151B26]">
                    المضيف:{' '}
                    <span className="text-[#0D7C66]">
                      {playMode === 'online'
                        ? hostPlayStyle === 'player'
                          ? 'مشارك كلاعب في الطاولة'
                          : 'مذيع ومُنظّم فقط (يشرف على الليل والنهار)'
                        : 'إدارة كاملة للطاولة'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setRulesModalOpen(true)}
                    className="btn-ghost-arena inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-black"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-[#0D7C66]" />
                    الأدوار
                  </button>
                  {playMode === 'online' && (
                    <button
                      type="button"
                      onClick={handleLeaveOnlineRoom}
                      className="btn-ghost-arena rounded-xl px-3.5 py-2.5 text-xs font-black text-rose-700"
                    >
                      إغلاق الغرفة
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={startGame}
                    disabled={players.length < 4}
                    className="btn-mint inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-black disabled:opacity-45"
                  >
                    <span>وزّع الأدوار وابدأ ({players.length})</span>
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ) : (
              /* Guest Lobby Header */
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl poster-card p-5">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#E6F7F2] border border-[#0D7C66]/40 px-2.5 py-0.5 text-[11px] font-black text-[#0A6656]">
                    <UserCheck className="h-3.5 w-3.5" />
                    أنت متصل بالصالة كلاعب: {myPublicPlayer?.name || joinName}
                  </span>
                  <h2 className="mt-1.5 font-display text-xl sm:text-2xl font-black text-[#151B26]">
                    بانتظار المضيف ليضغط «وزّع الأدوار وابدأ»...
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={handleLeaveOnlineRoom}
                  className="btn-ghost-arena rounded-xl px-4 py-2 text-xs font-black text-rose-700"
                >
                  مغادرة الغرفة
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {isHost && (
                <div className="lg:col-span-5 space-y-5">
                  {/* Host Participation Mode in Online Lobby */}
                  {playMode === 'online' && (
                    <div className="rounded-2xl poster-card p-5 space-y-4 border-2 border-[#0D7C66]/40">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-black text-[#151B26]">وضع المضيف على هذه الشاشة</h3>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => updateHostSeat(true)}
                          className={`rounded-xl border-[1.5px] border-[#151B26] py-2.5 px-3 text-xs font-black transition ${
                            hostPlayStyle === 'player'
                              ? 'bg-[#0D7C66] text-white shadow-[2px_2px_0px_#151B26]'
                              : 'bg-[#F7F4ED] text-[#151B26]'
                          }`}
                        >
                          👤 أنا ألعب معهم
                        </button>
                        <button
                          type="button"
                          onClick={() => updateHostSeat(false)}
                          className={`rounded-xl border-[1.5px] border-[#151B26] py-2.5 px-3 text-xs font-black transition ${
                            hostPlayStyle === 'moderator'
                              ? 'bg-[#7C3AED] text-white shadow-[2px_2px_0px_#151B26]'
                              : 'bg-[#F7F4ED] text-[#151B26]'
                          }`}
                        >
                          🎙️ أنا المذيع فقط
                        </button>
                      </div>

                      {hostPlayStyle === 'player' && (
                        <form onSubmit={saveHostSelfIdentity} className="space-y-3 pt-2 border-t border-[#151B26]/10">
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={hostJoinedName}
                              onChange={(e) => setHostJoinedName(e.target.value)}
                              placeholder="اسمك على الطاولة..."
                              className="flex-1 rounded-xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] px-3 py-2 text-xs font-black text-[#151B26] focus:bg-white focus:outline-none"
                            />
                            <button type="submit" className="btn-mint rounded-xl px-3.5 py-2 text-xs font-black">
                              حفظ
                            </button>
                          </div>
                          <div className="grid grid-cols-6 gap-1.5">
                            {MAFIA_CHARACTERS.slice(0, 12).map((char) => (
                              <button
                                key={char.id}
                                type="button"
                                onClick={() => {
                                  setHostJoinedChar(char);
                                  setPlayers((prev) =>
                                    prev.map((p) =>
                                      p.clientId === tabClientId ? { ...p, character: char } : p
                                    )
                                  );
                                }}
                                className={`rounded-lg p-0.5 transition ${
                                  hostJoinedChar.id === char.id
                                    ? 'ring-2 ring-[#0D7C66] scale-105'
                                    : 'opacity-70 hover:opacity-100'
                                }`}
                              >
                                <GulfAvatar character={char} size={36} className="w-full h-auto rounded-md" />
                              </button>
                            ))}
                          </div>
                        </form>
                      )}
                    </div>
                  )}

                  {/* Add Manual / Local Seat */}
                  <form onSubmit={addLobbyPlayer} className="rounded-2xl poster-card p-5 space-y-4">
                    <h3 className="text-base font-black text-[#151B26]">
                      {playMode === 'online'
                        ? `إضافة مقعد محلي (بدون جوال) (${players.length}/١٦)`
                        : `أضف لاعباً للطاولة (${players.length}/١٦)`}
                    </h3>
                    <div>
                      <label className="block text-xs font-black text-[#151B26] mb-1.5">اسم اللاعب</label>
                      <input
                        type="text"
                        value={newPlayerName}
                        onChange={(e) => setNewPlayerName(e.target.value)}
                        placeholder="اكتب الاسم هنا..."
                        className="w-full rounded-xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] px-4 py-2.5 text-sm font-black text-[#151B26] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-black text-[#151B26] mb-2">
                        اختر الشخصية: <span className="text-[#0D7C66]">{newPlayerChar.name}</span>
                      </label>
                      <div className="grid grid-cols-6 gap-2">
                        {MAFIA_CHARACTERS.map((char) => (
                          <button
                            key={char.id}
                            type="button"
                            onClick={() => setNewPlayerChar(char)}
                            className={`relative rounded-xl p-0.5 transition ${
                              newPlayerChar.id === char.id
                                ? 'ring-2 ring-[#0D7C66] scale-105'
                                : 'opacity-70 hover:opacity-100'
                            }`}
                          >
                            <GulfAvatar character={char} size={44} className="w-full h-auto rounded-lg" />
                          </button>
                        ))}
                      </div>
                    </div>
                    <button
                      type="submit"
                      className="btn-coral w-full inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-black"
                    >
                      <Plus className="h-4 w-4" />
                      {playMode === 'online' ? 'إضافة مقعد محلي إضافي' : 'إضافة اللاعب'}
                    </button>
                  </form>

                  {/* Role Settings */}
                  <div className="rounded-2xl poster-card p-5 space-y-3.5">
                    <h3 className="text-base font-black text-[#151B26]">إعدادات الأدوار والقوانين</h3>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-[#151B26]">🕶️ عدد المافيا</span>
                      <div className="flex items-center gap-1.5">
                        {[1, 2, 3].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setMafiaCount(n)}
                            className={`h-8 w-8 rounded-lg border border-[#151B26] text-xs font-black transition ${
                              mafiaCount === n ? 'bg-[#D6452D] text-white' : 'bg-[#F7F4ED] text-[#151B26]'
                            }`}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                    </div>

                    {[
                      { label: '🛡️ الطبيب (يحمي لاعباً كل ليلة)', val: enableDoctor, set: setEnableDoctor },
                      { label: '🔎 المحقق (يكشف هوية لاعب كل ليلة)', val: enableDetective, set: setEnableDetective },
                      { label: '🎯 الصياد (طلقة انتقام أخيرة عند خروجه)', val: enableHunter, set: setEnableHunter },
                      { label: '👑 العمدة (يكشف لقبه ليصبح صوته ×٢)', val: enableMayor, set: setEnableMayor },
                      { label: '🤐 المُسْكِت — حليف المافيا (يمنع من الكلام)', val: enableSilencer, set: setEnableSilencer },
                      { label: '🃏 المخادع / الجوكر (يفوز وحده لو أخرجوه)', val: enableJester, set: setEnableJester },
                    ].map((r) => (
                      <label key={r.label} className="flex items-center justify-between gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                        <span>{r.label}</span>
                        <input
                          type="checkbox"
                          checked={r.val}
                          onChange={(e) => r.set(e.target.checked)}
                          className="h-4 w-4 accent-[#0D7C66] shrink-0"
                        />
                      </label>
                    ))}

                    <div className="pt-2.5 border-t border-[#151B26]/10 space-y-2.5">
                      <label className="flex items-center justify-between gap-2 text-xs font-extrabold text-[#151B26] cursor-pointer">
                        <span>⚡ تفعيل «أحداث الطاولة المفاجئة» كل صباح</span>
                        <input
                          type="checkbox"
                          checked={enableMorningTwists}
                          onChange={(e) => setEnableMorningTwists(e.target.checked)}
                          className="h-4 w-4 accent-[#D97706] shrink-0"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-2 text-xs font-extrabold text-[#151B26] cursor-pointer">
                        <span>👁️ كشف دور اللاعب فور خروجه</span>
                        <input
                          type="checkbox"
                          checked={revealRoleOnExit}
                          onChange={(e) => setRevealRoleOnExit(e.target.checked)}
                          className="h-4 w-4 accent-[#0D7C66] shrink-0"
                        />
                      </label>
                    </div>

                    <div className="pt-2.5 border-t border-[#151B26]/10 flex items-center justify-between">
                      <span className="text-xs font-black text-[#151B26]">مدة النقاش النهاري</span>
                      <div className="flex items-center gap-1.5">
                        {[60, 120, 180].map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => {
                              playTone('click');
                              setDefaultDiscussionSec(sec);
                            }}
                            className={`rounded-lg border border-[#151B26] px-2.5 py-1 text-xs font-black transition ${
                              defaultDiscussionSec === sec
                                ? 'bg-[#0D7C66] text-white'
                                : 'bg-[#F7F4ED] text-[#151B26]'
                            }`}
                          >
                            {sec}ث
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Roster Grid (Visible to Both Host and Online Guests!) */}
              <div className={`${isHost ? 'lg:col-span-7' : 'lg:col-span-12'} rounded-2xl poster-card p-5`}>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-base font-black text-[#151B26]">
                    اللاعبون على الطاولة ({viewPublicPlayers.length} / ١٦)
                  </h3>
                  {viewPublicPlayers.length < 4 && (
                    <span className="rounded-lg bg-amber-100 border border-amber-300 px-2.5 py-0.5 text-[11px] font-black text-amber-900">
                      مطلوب ٤ لاعبين على الأقل للبدء
                    </span>
                  )}
                </div>

                {viewPublicPlayers.length === 0 ? (
                  <div className="rounded-2xl border-2 border-dashed border-[#151B26]/20 bg-[#F7F4ED] p-10 text-center">
                    <Users className="mx-auto h-10 w-10 text-[#0D7C66] opacity-80" />
                    <div className="mt-3 text-sm font-black text-[#151B26]">
                      الطاولة جاهزة وبانتظار انضمام اللاعبين عبر رابط الدعوة!
                    </div>
                    <p className="mt-1.5 text-xs font-medium text-slate-600 max-w-md mx-auto">
                      انسخ رابط الدعوة بالأعلى وأرسله لأصدقائك في واتساب أو ديسكورد — كل من يدخل بالرابط يظهر هنا فوراً.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {viewPublicPlayers.map((p) => {
                      const charObj = getCharById(p.characterId);
                      const isMe = p.clientId === tabClientId;
                      return (
                        <div
                          key={p.id}
                          className={`relative flex flex-col items-center rounded-2xl border p-3.5 text-center ${
                            isMe
                              ? 'border-[#0D7C66] border-2 bg-[#E6F7F2]'
                              : 'border-[#151B26]/20 bg-[#F7F4ED]'
                          }`}
                        >
                          {isHost && p.clientId !== tabClientId && (
                            <button
                              type="button"
                              onClick={() => removeLobbyPlayer(p.id)}
                              className="absolute top-2 left-2 text-slate-400 hover:text-[#D6452D] transition"
                              title="إزالة من الغرفة"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {p.isOnline ? (
                            <span
                              className="absolute top-2 right-2 flex h-2.5 w-2.5 rounded-full bg-[#10D9A3] ring-2 ring-white"
                              title="متصل من جهازه أونلاين"
                            />
                          ) : (
                            <span
                              className="absolute top-2 right-2 text-[9px] font-black text-slate-500"
                              title="مقعد محلي"
                            >
                              📱
                            </span>
                          )}
                          <GulfAvatar character={charObj} size={58} className="rounded-xl" />
                          <div className="mt-2 text-sm font-black text-[#151B26]">
                            {p.name} {isMe && <span className="text-[#0D7C66] text-xs">(أنت)</span>}
                          </div>
                          <div className="text-[11px] font-bold text-slate-500">{charObj.name}</div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {!isHost && guestPublicState && (
                  <div className="mt-6 rounded-2xl border border-[#151B26]/15 bg-[#F7F4ED] p-4">
                    <div className="text-xs font-black text-[#151B26] mb-2">إعدادات الجولة الحالية:</div>
                    <div className="flex flex-wrap gap-2 text-[11px] font-bold text-slate-700">
                      <span className="rounded-lg bg-white border border-slate-300 px-2.5 py-1">
                        🕶️ عدد المافيا: {guestPublicState.settings.mafiaCount}
                      </span>
                      {guestPublicState.settings.enableDoctor && (
                        <span className="rounded-lg bg-white border border-slate-300 px-2.5 py-1">🛡️ الطبيب</span>
                      )}
                      {guestPublicState.settings.enableDetective && (
                        <span className="rounded-lg bg-white border border-slate-300 px-2.5 py-1">🔎 المحقق</span>
                      )}
                      {guestPublicState.settings.enableHunter && (
                        <span className="rounded-lg bg-white border border-slate-300 px-2.5 py-1">🎯 الصياد</span>
                      )}
                      {guestPublicState.settings.enableMayor && (
                        <span className="rounded-lg bg-white border border-slate-300 px-2.5 py-1">👑 العمدة</span>
                      )}
                      {guestPublicState.settings.enableSilencer && (
                        <span className="rounded-lg bg-white border border-slate-300 px-2.5 py-1">🤐 المُسْكِت</span>
                      )}
                      {guestPublicState.settings.enableJester && (
                        <span className="rounded-lg bg-white border border-slate-300 px-2.5 py-1">🃏 المخادع</span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================= 3A. ROLE REVEAL: ONLINE MULTIPLAYER (PRIVATE ON EACH DEVICE!) ================= */}
        {viewPhase === 'reveal' && playMode === 'online' && (
          <div className="mx-auto max-w-md text-center animate-pop-in space-y-5">
            {myPublicPlayer && mySecretRole ? (
              <div className="rounded-3xl poster-card p-7">
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#0D7C66]/40 bg-[#E6F7F2] px-3 py-1 text-xs font-black text-[#0A6656]">
                  🔒 دورك السري المشفّر على جهازك فقط
                </div>

                <div className="mt-4 flex justify-center">
                  <GulfAvatar
                    character={getCharById(myPublicPlayer.characterId)}
                    size={86}
                    className="rounded-2xl ring-2 ring-[#0D7C66]"
                  />
                </div>

                <h2 className="mt-4 font-display text-2xl font-black text-[#151B26]">
                  أهلاً <span className="text-[#0D7C66]">{myPublicPlayer.name}</span>
                </h2>
                <p className="mt-1 text-xs font-bold text-slate-500">
                  تأكد إن ما أحد يطالع شاشتك قبل ما تكشف البطاقة!
                </p>

                {roleVisible ? (
                  <div
                    className="mt-6 rounded-2xl border-2 p-5 animate-pop-in"
                    style={{
                      backgroundColor: MAFIA_ROLE_INFO[mySecretRole].bg,
                      borderColor: MAFIA_ROLE_INFO[mySecretRole].border,
                    }}
                  >
                    <div className="text-xs font-extrabold text-slate-600">دورك السري في هذه الجولة</div>
                    <div
                      className="mt-1 font-display text-3xl font-black"
                      style={{ color: MAFIA_ROLE_INFO[mySecretRole].color }}
                    >
                      {MAFIA_ROLE_INFO[mySecretRole].emoji} {MAFIA_ROLE_INFO[mySecretRole].label}
                    </div>
                    <p className="mt-2.5 text-xs font-bold leading-relaxed text-slate-700">
                      {MAFIA_ROLE_INFO[mySecretRole].description}
                    </p>
                    {myAllies.length > 0 && (
                      <div className="mt-3 rounded-xl border border-rose-300 bg-white/85 px-3 py-2 text-xs font-black text-rose-800">
                        🤝 شركاؤك في العصابة:{' '}
                        {myAllies
                          .map((a) => `${a.name} (${MAFIA_ROLE_INFO[a.role].label})`)
                          .join(' · ')}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="mt-6 rounded-2xl border-2 border-dashed border-[#151B26]/25 bg-[#F7F4ED] p-7">
                    <EyeOff className="mx-auto h-9 w-9 text-slate-400" />
                    <p className="mt-2 text-xs font-bold text-slate-600">
                      بطاقتك مخفية لحمايتك من أنظار من حولك
                    </p>
                  </div>
                )}

                <div className="mt-6 space-y-2.5">
                  {!roleVisible ? (
                    <button
                      type="button"
                      onClick={() => {
                        playTone('click');
                        setRoleVisible(true);
                      }}
                      className="btn-mint w-full inline-flex items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-black"
                    >
                      <Eye className="h-4 w-4" />
                      اكشف دوري السري على شاشتي
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setRoleVisible(false)}
                        className="btn-ghost-arena w-full rounded-xl py-2.5 text-xs font-black"
                      >
                        أخفِ البطاقة الآن
                      </button>
                      {!myPublicPlayer.ready ? (
                        <button
                          type="button"
                          onClick={toggleReadyRevealOnline}
                          className="btn-coral w-full inline-flex items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-black"
                        >
                          <Check className="h-4 w-4" />
                          <span>عرفت دوري — جاهز لبدء الليل 🌙</span>
                        </button>
                      ) : (
                        <div className="rounded-xl bg-[#E6F7F2] border border-[#0D7C66] py-3 text-xs font-black text-[#0A6656]">
                          ✅ تم تسجيل جاهزيتك ({readyCount} / {viewPublicPlayers.length}) — بانتظار البقية...
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            ) : (
              /* Host Moderator View in Online Reveal */
              <div className="rounded-3xl poster-card p-7">
                <div className="text-xs font-black text-[#0D7C66]">لوحة المذيع · توزيع الأدوار السري</div>
                <h2 className="mt-2 font-display text-2xl font-black text-[#151B26]">
                  استلم كل لاعب دوره على جواله الآن!
                </h2>
                <p className="mt-2 text-xs font-bold text-slate-600">
                  الجاهزون: {readyCount} من {viewPublicPlayers.length} لاعب
                </p>
              </div>
            )}

            {/* Host readiness status & Start Night button */}
            {isHost && (
              <div className="rounded-2xl poster-card p-5 space-y-3 text-right">
                <div className="flex items-center justify-between text-xs font-black text-[#151B26]">
                  <span>حالة جاهزية اللاعبين:</span>
                  <span className="text-[#0D7C66]">
                    {readyCount} / {viewPublicPlayers.length}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {viewPublicPlayers.map((p) => (
                    <span
                      key={p.id}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                        p.ready
                          ? 'border-[#0D7C66] bg-[#E6F7F2] text-[#0A6656]'
                          : 'border-slate-300 bg-[#F7F4ED] text-slate-600'
                      }`}
                    >
                      {p.ready ? '✅' : '⏳'} {p.name}
                    </span>
                  ))}
                </div>
                {players.some((p) => !p.clientId) && (
                  <p className="text-[11px] font-bold text-amber-800">
                    ملاحظة: يوجد مقاعد محلية بدون جوال — يمكنك البدء عندما ينتهي اللاعبون الأونلاين أو كشف دورهم شفهياً.
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => {
                    playTone('buzzer');
                    setPhase('night-mafia');
                  }}
                  className="btn-mint w-full rounded-xl py-3 text-sm font-black"
                >
                  ابدأ الليلة الأولى للجميع الآن 🌙
                </button>
              </div>
            )}
          </div>
        )}

        {/* ================= 3B. ROLE REVEAL: LOCAL PASS-AND-PLAY ================= */}
        {viewPhase === 'reveal' && playMode === 'local' && players[revealIdx] && (
          <div className="mx-auto max-w-md text-center animate-pop-in">
            <div className="rounded-3xl poster-card p-7">
              <div className="inline-block rounded-lg border border-[#151B26]/20 bg-[#F7F4ED] px-3 py-1 text-xs font-black text-slate-600">
                اللاعب {revealIdx + 1} من {players.length}
              </div>

              <div className="mt-4 flex justify-center">
                <GulfAvatar
                  character={players[revealIdx].character}
                  size={86}
                  className="rounded-2xl ring-2 ring-[#0D7C66]"
                />
              </div>

              <h2 className="mt-4 font-display text-2xl font-black text-[#151B26]">
                مرّر الشاشة إلى: <span className="text-[#0D7C66]">{players[revealIdx].name}</span>
              </h2>
              <p className="mt-1 text-xs font-bold text-slate-500">تأكد إن محد يشوف البطاقة غيرك!</p>

              {roleVisible ? (
                <div
                  className="mt-6 rounded-2xl border-2 p-5 animate-pop-in"
                  style={{
                    backgroundColor: MAFIA_ROLE_INFO[players[revealIdx].role].bg,
                    borderColor: MAFIA_ROLE_INFO[players[revealIdx].role].border,
                  }}
                >
                  <div className="text-xs font-extrabold text-slate-600">دورك السري</div>
                  <div
                    className="mt-1 font-display text-3xl font-black"
                    style={{ color: MAFIA_ROLE_INFO[players[revealIdx].role].color }}
                  >
                    {MAFIA_ROLE_INFO[players[revealIdx].role].emoji}{' '}
                    {MAFIA_ROLE_INFO[players[revealIdx].role].label}
                  </div>
                  <p className="mt-2.5 text-xs font-bold leading-relaxed text-slate-700">
                    {MAFIA_ROLE_INFO[players[revealIdx].role].description}
                  </p>
                  {MAFIA_ROLE_INFO[players[revealIdx].role].team === 'mafia' &&
                    (() => {
                      const allies = players.filter(
                        (p) =>
                          p.id !== players[revealIdx].id &&
                          MAFIA_ROLE_INFO[p.role].team === 'mafia'
                      );
                      if (allies.length === 0) return null;
                      return (
                        <div className="mt-3 rounded-xl border border-rose-300 bg-white/85 px-3 py-2 text-xs font-black text-rose-800">
                          🤝 شركاؤك في العصابة:{' '}
                          {allies
                            .map((a) => `${a.name} (${MAFIA_ROLE_INFO[a.role].label})`)
                            .join(' · ')}
                        </div>
                      );
                    })()}
                </div>
              ) : (
                <div className="mt-6 rounded-2xl border-2 border-dashed border-[#151B26]/25 bg-[#F7F4ED] p-7">
                  <EyeOff className="mx-auto h-9 w-9 text-slate-400" />
                  <p className="mt-2 text-xs font-bold text-slate-600">الدور مخفي حفاظاً على السرية</p>
                </div>
              )}

              <div className="mt-6">
                {!roleVisible ? (
                  <button
                    type="button"
                    onClick={() => {
                      playTone('click');
                      setRoleVisible(true);
                    }}
                    className="btn-mint w-full inline-flex items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-black"
                  >
                    <Eye className="h-4 w-4" />
                    اكشف دوري السري
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      playTone('click');
                      if (revealIdx + 1 < players.length) {
                        setRevealIdx((i) => i + 1);
                        setRoleVisible(false);
                      } else {
                        setPhase('night-mafia');
                      }
                    }}
                    className="btn-coral w-full rounded-xl py-3.5 text-sm font-black"
                  >
                    {revealIdx + 1 < players.length ? 'أخفِ الدور ومرّر للتالي' : 'ابدأ الليلة الأولى 🌙'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================= 4. NIGHT PHASES ================= */}
        {isNightPhase && (
          <div className="mx-auto max-w-3xl animate-pop-in space-y-5">
            {/* Persistent personal Role reminder pill in online mode */}
            {playMode === 'online' && mySecretRole && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/15 bg-[#1B2233] px-4 py-2.5 text-xs text-white">
                <span className="font-bold text-slate-300">
                  دورك السري:{' '}
                  <strong className="text-[#7CE3C6]">
                    {MAFIA_ROLE_INFO[mySecretRole].emoji} {MAFIA_ROLE_INFO[mySecretRole].label}
                  </strong>
                  {!myPublicPlayer?.alive && <span className="mr-2 text-rose-400">(خارج اللعب 💀)</span>}
                </span>
                <span className="text-[11px] text-slate-400">الليلة {viewNightNumber}</span>
              </div>
            )}

            {/* 4A. NIGHT - MAFIA */}
            {viewPhase === 'night-mafia' && (
              <div className="rounded-3xl border-2 border-rose-400/40 bg-[#1B2233] p-6 sm:p-8 text-center shadow-2xl">
                <div className="inline-flex items-center gap-2 rounded-full bg-rose-500/20 border border-rose-400/40 px-4 py-1 text-xs font-black text-rose-200">
                  <Moon className="h-4 w-4" />
                  الليلة {viewNightNumber} · دور المافيا
                </div>

                {canActInCurrentNight('mafia') ? (
                  <>
                    <h2 className="mt-3 font-display text-2xl sm:text-3xl font-black text-white">
                      {playMode === 'online' && mySecretRole === 'mafia'
                        ? 'أنت من المافيا! اختر ضحية هذه الليلة بصمت'
                        : 'تصحى المافيا بصمت وتختار هدفها'}
                    </h2>
                    {playMode === 'local' && (
                      <div className="mt-3 mx-auto max-w-xl rounded-xl border border-rose-400/25 bg-white/5 px-4 py-2 text-xs font-bold text-rose-100/90 flex items-center justify-center gap-2">
                        <Mic className="h-3.5 w-3.5 text-rose-300 shrink-0" />
                        <span>نص المذيع: «الجميع يغمض عيونه الآن... يا مافيا اصحوا بصمت وأشيروا لهدفكم الليلة!»</span>
                      </div>
                    )}

                    <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                      {alivePublicPlayers.map((p) => {
                        const selected =
                          playMode === 'online' && networkRole === 'guest'
                            ? myRemotePickId === p.id
                            : mafiaTargetId === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              playTone('click');
                              if (playMode === 'online' && networkRole === 'guest') {
                                setMyRemotePickId(p.id);
                              } else {
                                setMafiaTargetId(p.id);
                              }
                            }}
                            className={`flex flex-col items-center rounded-2xl border-2 p-3.5 transition ${
                              selected
                                ? 'border-rose-400 bg-rose-500/25 scale-105'
                                : 'border-white/15 bg-[#121826] hover:border-rose-300/60'
                            }`}
                          >
                            <GulfAvatar character={getCharById(p.characterId)} size={56} className="rounded-xl" />
                            <span className="mt-2 text-sm font-extrabold text-white">{p.name}</span>
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      disabled={
                        playMode === 'online' && networkRole === 'guest' ? !myRemotePickId : !mafiaTargetId
                      }
                      onClick={() => {
                        if (playMode === 'online' && networkRole === 'guest') {
                          sendGuestAction('mafia-kill', myRemotePickId);
                        } else {
                          confirmMafiaKill();
                        }
                      }}
                      className="mt-7 btn-coral inline-flex items-center gap-2 rounded-xl px-8 py-3.5 text-sm font-black disabled:opacity-45"
                    >
                      <Skull className="h-4 w-4" />
                      تأكيد اختيار المافيا
                    </button>
                  </>
                ) : (
                  <div className="py-10 space-y-4">
                    <Moon className="mx-auto h-14 w-14 text-rose-300/80 animate-pulse" />
                    <h2 className="font-display text-2xl sm:text-3xl font-black text-white">
                      الجميع نيام في الظلام...
                    </h2>
                    <p className="text-sm font-bold text-rose-100/80 max-w-md mx-auto">
                      المافيا تصحو الآن وتختار ضحيتها من جهازها بسرية تامة — انتظر لحظة حتى تنتهي المرحلة.
                    </p>
                    {isHost && isLocalRoleHolder('mafia') && (
                      <div className="pt-4 border-t border-white/10">
                        <p className="text-xs font-bold text-amber-300 mb-3">
                          أحد لاعبي المافيا مقعد محلي (بدون جوال) — يمكنك اختيار الهدف بالنيابة عنه:
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-w-xl mx-auto">
                          {alivePublicPlayers.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => confirmMafiaKill(p.id)}
                              className="rounded-xl border border-rose-400/50 bg-[#121826] p-2.5 text-xs font-black text-white hover:bg-rose-500/30"
                            >
                              {p.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 4B. NIGHT - SILENCER */}
            {viewPhase === 'night-silencer' && (
              <div className="rounded-3xl border-2 border-pink-400/40 bg-[#251526] p-6 sm:p-8 text-center shadow-2xl">
                <div className="inline-flex items-center gap-2 rounded-full bg-pink-500/20 border border-pink-400/40 px-4 py-1 text-xs font-black text-pink-200">
                  <MicOff className="h-4 w-4" />
                  الليلة {viewNightNumber} · دور المُسْكِت
                </div>

                {canActInCurrentNight('silencer') ? (
                  <>
                    <h2 className="mt-3 font-display text-2xl sm:text-3xl font-black text-white">
                      يصحى المُسْكِت... من تمنعه من الكلام غداً؟
                    </h2>
                    <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                      {alivePublicPlayers.map((p) => {
                        const selected =
                          playMode === 'online' && networkRole === 'guest'
                            ? myRemotePickId === p.id
                            : silencedId === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              playTone('click');
                              if (playMode === 'online' && networkRole === 'guest') {
                                setMyRemotePickId(p.id);
                              } else {
                                setSilencedId(p.id);
                              }
                            }}
                            className={`flex flex-col items-center rounded-2xl border-2 p-3.5 transition ${
                              selected
                                ? 'border-pink-400 bg-pink-500/25 scale-105'
                                : 'border-white/15 bg-[#121826] hover:border-pink-300/60'
                            }`}
                          >
                            <GulfAvatar character={getCharById(p.characterId)} size={56} className="rounded-xl" />
                            <span className="mt-2 text-sm font-extrabold text-white">{p.name}</span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        disabled={
                          playMode === 'online' && networkRole === 'guest' ? !myRemotePickId : !silencedId
                        }
                        onClick={() => {
                          if (playMode === 'online' && networkRole === 'guest') {
                            sendGuestAction('silencer-pick', myRemotePickId);
                          } else {
                            confirmSilencerPick();
                          }
                        }}
                        className="btn-coral inline-flex items-center gap-2 rounded-xl px-8 py-3.5 text-sm font-black disabled:opacity-45"
                      >
                        <MicOff className="h-4 w-4" />
                        تأكيد إسكات اللاعب
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (playMode === 'online' && networkRole === 'guest') {
                            sendGuestAction('silencer-pick', null);
                          } else {
                            confirmSilencerPick(null);
                          }
                        }}
                        className="rounded-xl border border-white/25 bg-white/10 px-5 py-3.5 text-xs font-black text-white hover:bg-white/20 transition"
                      >
                        تخطي هذه الليلة
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="py-10 space-y-4">
                    <MicOff className="mx-auto h-14 w-14 text-pink-300/80 animate-pulse" />
                    <h2 className="font-display text-2xl sm:text-3xl font-black text-white">
                      المُسْكِت يتحرك في الظلام الآن...
                    </h2>
                    <p className="text-sm font-bold text-pink-100/80">
                      انتظر اختياره للانتقال للمرحلة التالية.
                    </p>
                    {isHost && isLocalRoleHolder('silencer') && (
                      <button
                        type="button"
                        onClick={() => confirmSilencerPick(null)}
                        className="btn-ghost-arena rounded-xl px-5 py-2.5 text-xs font-black"
                      >
                        تخطي دور المقعد المحلي
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 4C. NIGHT - DOCTOR */}
            {viewPhase === 'night-doctor' && (
              <div className="rounded-3xl border-2 border-emerald-400/40 bg-[#142529] p-6 sm:p-8 text-center shadow-2xl">
                <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-4 py-1 text-xs font-black text-emerald-200">
                  <Shield className="h-4 w-4" />
                  الليلة {viewNightNumber} · دور الطبيب
                </div>

                {canActInCurrentNight('doctor') ? (
                  <>
                    <h2 className="mt-3 font-display text-2xl sm:text-3xl font-black text-white">
                      يصحى الطبيب... من تحمي هذه الليلة؟
                    </h2>
                    {lastDoctorSaveId && (
                      <p className="mt-1 text-xs text-emerald-200/80">
                        قاعدة العدالة: لا يمكن حماية نفس الشخص الذي حميته الليلة الماضية.
                      </p>
                    )}

                    <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                      {alivePublicPlayers.map((p) => {
                        const locked = isHost && p.id === lastDoctorSaveId;
                        const selected =
                          playMode === 'online' && networkRole === 'guest'
                            ? myRemotePickId === p.id
                            : doctorSaveId === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            disabled={locked}
                            onClick={() => {
                              playTone('click');
                              if (playMode === 'online' && networkRole === 'guest') {
                                setMyRemotePickId(p.id);
                              } else {
                                setDoctorSaveId(p.id);
                              }
                            }}
                            className={`flex flex-col items-center rounded-2xl border-2 p-3.5 transition ${
                              locked
                                ? 'border-white/5 bg-[#0F1720] opacity-35 cursor-not-allowed'
                                : selected
                                ? 'border-emerald-400 bg-emerald-500/25 scale-105'
                                : 'border-white/15 bg-[#121826] hover:border-emerald-300/60'
                            }`}
                          >
                            <GulfAvatar character={getCharById(p.characterId)} size={56} className="rounded-xl" />
                            <span className="mt-2 text-sm font-extrabold text-white">{p.name}</span>
                            {locked && <span className="text-[10px] text-slate-400">حُمي بالأمس</span>}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      disabled={
                        playMode === 'online' && networkRole === 'guest' ? !myRemotePickId : !doctorSaveId
                      }
                      onClick={() => {
                        if (playMode === 'online' && networkRole === 'guest') {
                          sendGuestAction('doctor-save', myRemotePickId);
                        } else {
                          confirmDoctorSave();
                        }
                      }}
                      className="mt-7 btn-mint inline-flex items-center gap-2 rounded-xl px-8 py-3.5 text-sm font-black disabled:opacity-45"
                    >
                      <Shield className="h-4 w-4" />
                      تأكيد الحماية
                    </button>
                  </>
                ) : (
                  <div className="py-10 space-y-4">
                    <Shield className="mx-auto h-14 w-14 text-emerald-300/80 animate-pulse" />
                    <h2 className="font-display text-2xl sm:text-3xl font-black text-white">
                      الطبيب يختار من يحمي هذه الليلة...
                    </h2>
                    <p className="text-sm font-bold text-emerald-100/80">
                      تحدّد الحماية الآن بسرية على جهاز الطبيب.
                    </p>
                    {isHost && isLocalRoleHolder('doctor') && (
                      <div className="pt-4 border-t border-white/10">
                        <p className="text-xs font-bold text-amber-300 mb-3">اختر من يحميه الطبيب (مقعد محلي):</p>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-w-xl mx-auto">
                          {alivePublicPlayers.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              disabled={p.id === lastDoctorSaveId}
                              onClick={() => confirmDoctorSave(p.id)}
                              className="rounded-xl border border-emerald-400/50 bg-[#121826] p-2.5 text-xs font-black text-white disabled:opacity-35 hover:bg-emerald-500/30"
                            >
                              {p.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 4D. NIGHT - DETECTIVE */}
            {viewPhase === 'night-detective' && (
              <div className="rounded-3xl border-2 border-amber-400/45 bg-[#221F18] p-6 sm:p-8 text-center shadow-2xl">
                <div className="inline-flex items-center gap-2 rounded-full bg-amber-500/20 border border-amber-400/40 px-4 py-1 text-xs font-black text-amber-200">
                  <Search className="h-4 w-4" />
                  الليلة {viewNightNumber} · دور المحقق
                </div>

                {canActInCurrentNight('detective') ? (
                  <>
                    <h2 className="mt-3 font-display text-2xl sm:text-3xl font-black text-white">
                      يصحى المحقق... اختر لاعباً لفحص هويته
                    </h2>

                    <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                      {alivePublicPlayers.map((p) => {
                        const alreadyInspected =
                          playMode === 'local'
                            ? Boolean(detectiveInspectId)
                            : networkRole === 'guest'
                            ? Boolean(myDetectiveResult)
                            : hostPlayStyle === 'moderator'
                            ? Boolean(detectiveInspectId)
                            : Boolean(myDetectiveResult);

                        const isPicked =
                          myDetectiveResult?.targetId === p.id ||
                          (isHost && hostPlayStyle === 'moderator' && detectiveInspectId === p.id) ||
                          (playMode === 'local' && detectiveInspectId === p.id);

                        return (
                          <button
                            key={p.id}
                            type="button"
                            disabled={alreadyInspected}
                            onClick={() => {
                              if (playMode === 'online' && networkRole === 'guest') {
                                sendGuestAction('detective-inspect', p.id);
                              } else {
                                triggerDetectiveInspect(p.id);
                              }
                            }}
                            className={`flex flex-col items-center rounded-2xl border-2 p-3.5 transition ${
                              isPicked
                                ? 'border-amber-400 bg-amber-500/25 scale-105'
                                : 'border-white/15 bg-[#121826] hover:border-amber-300/60 disabled:opacity-45'
                            }`}
                          >
                            <GulfAvatar character={getCharById(p.characterId)} size={56} className="rounded-xl" />
                            <span className="mt-2 text-sm font-extrabold text-white">{p.name}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Private Detective Inspect Outcome */}
                    {(() => {
                      const localTarget =
                        (playMode === 'local' || (isHost && hostPlayStyle === 'moderator')) && detectiveInspectId
                          ? players.find((p) => p.id === detectiveInspectId)
                          : null;

                      const resultView = myDetectiveResult
                        ? myDetectiveResult
                        : localTarget
                        ? {
                            targetName: localTarget.name,
                            isMafia: MAFIA_ROLE_INFO[localTarget.role].team === 'mafia',
                          }
                        : null;

                      if (!resultView) return null;
                      return (
                        <div
                          className={`mt-6 rounded-2xl border-2 p-4 animate-pop-in ${
                            resultView.isMafia
                              ? 'border-rose-400 bg-rose-500/20 text-rose-100'
                              : 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                          }`}
                        >
                          <div className="text-lg font-black">
                            نتيجة الفحص السرية عن «{resultView.targetName}»:{' '}
                            {resultView.isMafia ? '🚨 نعم! من صف عصابة المافيا!' : '✅ بريء (ليس من المافيا)'}
                          </div>
                        </div>
                      );
                    })()}

                    <button
                      type="button"
                      disabled={
                        playMode === 'local'
                          ? !detectiveInspectId
                          : networkRole === 'guest'
                          ? !myDetectiveResult
                          : hostPlayStyle === 'moderator'
                          ? !detectiveInspectId
                          : !myDetectiveResult
                      }
                      onClick={() => {
                        if (playMode === 'online' && networkRole === 'guest') {
                          sendGuestAction('detective-finish');
                        } else {
                          finishNightAndResolveMorning(doctorSaveId);
                        }
                      }}
                      className="mt-7 btn-mint inline-flex items-center gap-2 rounded-xl px-8 py-3.5 text-sm font-black disabled:opacity-45"
                    >
                      <Sun className="h-4 w-4" />
                      إعلان شروق الصباح
                    </button>
                  </>
                ) : (
                  <div className="py-10 space-y-4">
                    <Search className="mx-auto h-14 w-14 text-amber-300/80 animate-pulse" />
                    <h2 className="font-display text-2xl sm:text-3xl font-black text-white">
                      المحقق يفحص ملف أحد اللاعبين بسرية...
                    </h2>
                    <p className="text-sm font-bold text-amber-100/80">
                      ستشرق الشمس بمجرد انتهاء المحقق من فحصه.
                    </p>
                    {isHost && isLocalRoleHolder('detective') && (
                      <button
                        type="button"
                        onClick={() => finishNightAndResolveMorning(doctorSaveId)}
                        className="btn-mint rounded-xl px-6 py-2.5 text-xs font-black"
                      >
                        تخطي / إعلان شروق الصباح ☀️
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Host Emergency Advance ONLY if Moderator OR an online player dropped */}
            {isHost && playMode === 'online' && currentNightRoleNeeded && (
              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    playTone('click');
                    if (viewPhase === 'night-mafia') confirmMafiaKill(mafiaTargetId || alivePublicPlayers[0]?.id);
                    else if (viewPhase === 'night-silencer') confirmSilencerPick(null);
                    else if (viewPhase === 'night-doctor') finishNightAndResolveMorning(null);
                    else if (viewPhase === 'night-detective') finishNightAndResolveMorning(doctorSaveId);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-4 py-2 text-[11px] font-bold text-slate-300 hover:bg-white/15 transition"
                >
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
                  <span>تدخّل المضيف لتجاوز هذه المرحلة عند انقطاع اللاعب</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* ================= 5. HUNTER LAST REVENGE SHOT ================= */}
        {viewPhase === 'hunter-shot' && viewHunterContext && (
          <div className="mx-auto max-w-3xl animate-pop-in">
            <div className="rounded-3xl poster-card p-6 sm:p-8 text-center">
              <div className="inline-flex items-center gap-2 rounded-lg border border-[#151B26] bg-[#EFF6FF] px-4 py-1 text-xs font-black text-[#1E40AF]">
                <Crosshair className="h-4 w-4" />
                طلقة الصياد الأخيرة!
              </div>
              <h2 className="mt-3 font-display text-2xl sm:text-3xl font-black text-[#151B26]">
                خرج الصياد «{viewHunterContext.hunterName}» — من سيأخذ معه؟
              </h2>

              {playMode === 'local' ||
              (isHost && hostPlayStyle === 'moderator') ||
              myPublicPlayer?.id === viewHunterContext.hunterId ||
              (isHost && isLocalRoleHolder('hunter')) ? (
                <>
                  <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {alivePublicPlayers.map((p) => {
                      const picked =
                        playMode === 'online' && networkRole === 'guest'
                          ? myRemotePickId === p.id
                          : hunterShotId === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            playTone('click');
                            if (playMode === 'online' && networkRole === 'guest') setMyRemotePickId(p.id);
                            else setHunterShotId(p.id);
                          }}
                          className={`flex flex-col items-center rounded-2xl border-2 p-3.5 transition ${
                            picked
                              ? 'border-[#1E40AF] bg-[#EFF6FF] shadow-[4px_4px_0px_#151B26] scale-105'
                              : 'border-[#151B26]/20 bg-[#F7F4ED] hover:border-[#151B26]'
                          }`}
                        >
                          <GulfAvatar character={getCharById(p.characterId)} size={56} className="rounded-xl" />
                          <span className="mt-2 text-sm font-black text-[#151B26]">{p.name}</span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    disabled={
                      playMode === 'online' && networkRole === 'guest' ? !myRemotePickId : !hunterShotId
                    }
                    onClick={() => {
                      if (playMode === 'online' && networkRole === 'guest') {
                        channelRef.current?.send('MAFIA_HUNTER_SHOT', { targetId: myRemotePickId }, 'guest');
                      } else {
                        confirmHunterShot();
                      }
                    }}
                    className="mt-7 btn-coral inline-flex items-center gap-2 rounded-xl px-8 py-3.5 text-sm font-black disabled:opacity-45"
                  >
                    <Crosshair className="h-4 w-4" />
                    إطلاق الطلقة الأخيرة
                  </button>
                </>
              ) : (
                <div className="py-10 text-sm font-bold text-slate-600">
                  الصياد يصوّب بندقيته من جهازه الآن... استعدوا للمفاجأة!
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= 6. MORNING ================= */}
        {viewPhase === 'morning' && (
          <div className="mx-auto max-w-xl text-center animate-pop-in">
            <div className="rounded-3xl poster-card p-8">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border-[1.5px] border-[#151B26] bg-[#FEF3DC] text-[#B45309]">
                <Sun className="h-9 w-9" />
              </div>
              <h2 className="mt-4 font-display text-3xl font-black text-[#151B26]">
                صباح اليوم {viewNightNumber}
              </h2>
              <p className="mt-4 whitespace-pre-line rounded-2xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] p-5 text-base font-black leading-relaxed text-[#151B26]">
                {viewMorningReport}
              </p>

              {viewTwist && (
                <div className="mt-4 rounded-2xl border-2 border-[#D97706] bg-[#FEF3DC] p-4 text-right shadow-[3px_3px_0px_#151B26]">
                  <div className="flex items-center gap-2 text-xs font-black text-[#92400E]">
                    <Zap className="h-4 w-4 text-[#D97706] shrink-0" />
                    <span>
                      حدث الطاولة المفاجئ: {viewTwist.emoji} {viewTwist.title}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-bold leading-relaxed text-[#78350F]">{viewTwist.desc}</p>
                </div>
              )}

              {isHost ? (
                <button
                  type="button"
                  onClick={startVotingPhase}
                  className="mt-7 btn-coral inline-flex items-center gap-2 rounded-xl px-8 py-3.5 text-sm font-black"
                >
                  <Vote className="h-4 w-4" />
                  ابدأ النقاش والتصويت
                </button>
              ) : (
                <div className="mt-6 rounded-xl bg-[#F7F4ED] border border-slate-300 py-3 px-4 text-xs font-black text-slate-600">
                  بانتظار المضيف لفتح باب النقاش والتصويت...
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= 7. VOTING & DISCUSSION (LIVE CROSS-DEVICE BALLOT!) ================= */}
        {viewPhase === 'voting' && (
          <div className="mx-auto max-w-4xl animate-pop-in space-y-5">
            <div className="rounded-3xl poster-card p-6 sm:p-8 text-center">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <span className="inline-flex items-center gap-2 rounded-lg border border-[#151B26] bg-[#E6F7F2] px-3.5 py-1 text-xs font-black text-[#0A6656]">
                  <Vote className="h-4 w-4" />
                  النقاش والتصويت · اليوم {viewNightNumber} · الأحياء ({alivePublicPlayers.length}) · الأصوات ({totalVotesCast})
                </span>
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-xl border-[1.5px] border-[#151B26] px-3 py-1 text-sm font-black ${
                      viewDiscussionSeconds <= 15
                        ? 'bg-[#D6452D] text-white animate-pulse'
                        : 'bg-[#F7F4ED] text-[#151B26]'
                    }`}
                  >
                    <Clock className="h-4 w-4" />
                    {viewDiscussionSeconds} ثانية
                  </span>
                  {isHost && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          playTone('click');
                          setTimerPaused((p) => !p);
                        }}
                        className="btn-ghost-arena rounded-xl p-1.5"
                        title={viewTimerPaused ? 'استئناف' : 'إيقاف مؤقت'}
                      >
                        {viewTimerPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          playTone('click');
                          setDiscussionSeconds((s) => s + 30);
                        }}
                        className="btn-mint rounded-xl px-2.5 py-1 text-xs font-black"
                      >
                        +٣٠ث
                      </button>
                    </>
                  )}
                </div>
              </div>

              {(viewTwist || silencedAlivePlayer) && (
                <div className="mb-4 flex flex-wrap items-center justify-center gap-2">
                  {viewTwist && (
                    <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#D97706] bg-[#FEF3DC] px-3 py-1.5 text-xs font-black text-[#92400E]">
                      <Zap className="h-3.5 w-3.5 text-[#D97706]" />
                      {viewTwist.emoji} {viewTwist.title}: {viewTwist.desc}
                    </span>
                  )}
                  {silencedAlivePlayer && (
                    <span className="inline-flex items-center gap-1.5 rounded-xl border border-pink-500 bg-pink-50 px-3 py-1.5 text-xs font-black text-pink-800">
                      <MicOff className="h-3.5 w-3.5" />
                      ممنوع من الكلام اليوم: {silencedAlivePlayer.name} (إشارات فقط!)
                    </span>
                  )}
                </div>
              )}

              <h2 className="font-display text-2xl sm:text-3xl font-black text-[#151B26]">
                من المشتبه به على الطاولة؟
              </h2>
              <p className="mt-1 text-xs font-bold text-slate-500">
                {playMode === 'online' && myPublicPlayer?.alive
                  ? 'اضغط على أي لاعب لتصوّت ضده من جوالك مباشرة (أو اضغط «امتناع عن التصويت»)!'
                  : 'سجّل أصوات الطاولة بزرّي (+ / -) تحت كل لاعب أو اختر المشتبه به مباشرة'}
              </p>

              {/* Mayor ×2 Reveal Button (Shown to Online Mayor on their phone, or Host in Local/Moderator mode) */}
              {((playMode === 'local' && players.some((p) => p.alive && p.role === 'mayor')) ||
                (playMode === 'online' &&
                  ((myPublicPlayer?.alive && mySecretRole === 'mayor') ||
                    (isHost && hostPlayStyle === 'moderator' && players.some((p) => p.alive && p.role === 'mayor'))))) && (
                <div className="mt-4 flex justify-center">
                  {!viewMayorRevealed ? (
                    <button
                      type="button"
                      onClick={() => sendGuestAction('mayor-reveal')}
                      className="inline-flex items-center gap-1.5 rounded-xl border-[1.5px] border-[#0D7C66] bg-[#E6F7F2] px-4 py-2 text-xs font-black text-[#0A6656] shadow-[2px_2px_0px_#151B26] hover:bg-[#C4EFE0] transition"
                    >
                      <Crown className="h-4 w-4 text-[#D97706]" />
                      كشف هوية العمدة علناً (صوتي ×٢)
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#0D7C66] bg-[#E6F7F2] px-4 py-1.5 text-xs font-black text-[#0A6656]">
                      <Crown className="h-4 w-4 text-[#D97706]" />
                      العمدة المكشوف على الطاولة (صوته ×٢)
                    </span>
                  )}
                </div>
              )}

              {/* Tie / Leader Banner */}
              {maxVoteCount > 0 && (
                <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-[#151B26]/20 bg-[#F7F4ED] px-4 py-1.5 text-xs font-black text-[#151B26]">
                  {voteLeaders.length === 1 ? (
                    <span>
                      🔥 المتصدر للتصويت الآن:{' '}
                      <strong className="text-[#D6452D]">{voteLeaders[0].name}</strong> ({maxVoteCount} أصوات)
                    </span>
                  ) : (
                    <span className="text-[#B45309]">
                      ⚖️ تعادل في الأصوات ({maxVoteCount} لكل من:{' '}
                      {voteLeaders.map((p) => p.name).join(' و ')}) — احسموا الاختيار أو تخطوا!
                    </span>
                  )}
                </div>
              )}

              {playMode === 'online' && (
                <div className="mt-3 text-[11px] font-black text-[#0D7C66]">
                  صوّت من الأجهزة: {viewVotedPlayerIds.length} / {alivePublicPlayers.filter((p) => p.isOnline).length || alivePublicPlayers.length} لاعب
                </div>
              )}

              <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {alivePublicPlayers.map((p) => {
                  const vCount = viewVoteTallies[p.id] ?? 0;
                  const isLeader = maxVoteCount > 0 && vCount === maxVoteCount;
                  const isHostSelected = isHost && voteSelectionId === p.id;
                  const isMyOnlineVote = playMode === 'online' && myRemoteVoteSubmitted === p.id;
                  const isSilenced = viewSilencedId === p.id;
                  const isKnownMayor = viewMayorRevealed && p.revealedRole === 'mayor';
                  const hasVoted = viewVotedPlayerIds.includes(p.id);

                  return (
                    <div
                      key={p.id}
                      onClick={() => {
                        if (playMode === 'online' && myPublicPlayer?.alive) {
                          setMyRemoteVoteSubmitted(p.id);
                          sendGuestAction('cast-vote', p.id);
                          showToast(`تم تسجيل صوتك ضد «${p.name}»!`, 'info');
                        } else if (isHost) {
                          playTone('click');
                          setVoteSelectionId(p.id);
                        }
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && isHost) setVoteSelectionId(p.id);
                      }}
                      className={`relative cursor-pointer flex flex-col items-center rounded-2xl border-2 p-3.5 transition ${
                        isMyOnlineVote || isHostSelected
                          ? 'border-[#D6452D] bg-[#FDECE8] shadow-[4px_4px_0px_#151B26] scale-[1.03]'
                          : isLeader
                          ? 'border-[#D97706] bg-[#FEF3DC]'
                          : 'border-[#151B26]/20 bg-[#F7F4ED] hover:border-[#151B26]'
                      }`}
                    >
                      {isLeader && (
                        <span className="absolute -top-2.5 right-2 rounded-md border border-[#151B26] bg-[#D6452D] px-1.5 py-0.5 text-[10px] font-black text-white">
                          🔥 الأعلى
                        </span>
                      )}
                      {isSilenced && (
                        <span className="absolute -top-2.5 left-2 rounded-md border border-[#151B26] bg-pink-600 px-1.5 py-0.5 text-[10px] font-black text-white">
                          🤐 صامت
                        </span>
                      )}
                      {isKnownMayor && (
                        <span
                          className="absolute top-1.5 left-1.5 rounded-full bg-amber-400 p-1 text-[#151B26] border border-[#151B26]"
                          title="العمدة"
                        >
                          <Crown className="h-3 w-3" />
                        </span>
                      )}
                      <GulfAvatar character={getCharById(p.characterId)} size={56} className="rounded-xl" />
                      <span className="mt-2 text-sm font-black text-[#151B26]">
                        {p.name}
                        {hasVoted && (
                          <CheckCircle2 className="inline h-3.5 w-3.5 text-[#0D7C66] mr-1" />
                        )}
                      </span>

                      {playMode === 'online' ? (
                        <div className="mt-2 flex items-center gap-1.5">
                          <span className="rounded-lg border border-[#151B26]/20 bg-white px-2.5 py-0.5 text-xs font-black text-[#151B26]">
                            {vCount} أصوات
                          </span>
                          {isMyOnlineVote && (
                            <span className="rounded-lg bg-[#D6452D] px-2 py-0.5 text-[10px] font-black text-white">
                              صوتك
                            </span>
                          )}
                        </div>
                      ) : (
                        /* Local +/- Vote Counter */
                        <div className="mt-2.5 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => adjustPlayerVote(p.id, -1)}
                            disabled={vCount === 0}
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#151B26] bg-white text-[#151B26] disabled:opacity-35 hover:bg-slate-100"
                            title="إنقاص صوت"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-[28px] text-center font-display text-sm font-black text-[#151B26]">
                            {vCount}
                          </span>
                          <button
                            type="button"
                            onClick={() => adjustPlayerVote(p.id, 1)}
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#151B26] bg-[#0D7C66] text-white hover:bg-[#0A6855]"
                            title="إضافة صوت"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Online Player Skip Vote button */}
              {playMode === 'online' && myPublicPlayer?.alive && (
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setMyRemoteVoteSubmitted('skip');
                      sendGuestAction('cast-vote', 'skip');
                      showToast('امتنعت عن التصويت في هذا اليوم.', 'info');
                    }}
                    className={`rounded-xl border border-[#151B26]/30 px-4 py-2 text-xs font-black transition ${
                      myRemoteVoteSubmitted === 'skip'
                        ? 'bg-[#151B26] text-white'
                        : 'bg-[#F7F4ED] text-[#151B26] hover:bg-white'
                    }`}
                  >
                    {myRemoteVoteSubmitted === 'skip' ? '✓ امتنعت عن التصويت' : 'امتناع عن التصويت'}
                  </button>
                </div>
              )}

              {/* Host Finalize Decision Buttons */}
              {isHost && (
                <div className="mt-7 pt-5 border-t border-[#151B26]/10 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    disabled={!voteSelectionId}
                    onClick={() => confirmVoteOut(false)}
                    className="btn-coral rounded-xl px-7 py-3 text-sm font-black disabled:opacity-45"
                  >
                    {voteSelectionId
                      ? `اعتماد الإخراج: «${alivePublicPlayers.find((p) => p.id === voteSelectionId)?.name ?? ''}»`
                      : 'اختر المتصدر لإخراجه'}
                  </button>
                  <button
                    type="button"
                    onClick={() => confirmVoteOut(true)}
                    className="btn-ghost-arena rounded-xl px-6 py-3 text-xs font-black"
                  >
                    تخطي التصويت (بدون إخراج)
                  </button>
                </div>
              )}

              {/* Eliminated Graveyard */}
              {eliminatedPublicPlayers.length > 0 && (
                <div className="mt-6 rounded-2xl border border-[#151B26]/15 bg-[#F7F4ED] p-3.5 text-right">
                  <div className="text-[11px] font-black text-slate-500 mb-2">
                    🪦 الخارجون من الطاولة ({eliminatedPublicPlayers.length}):
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {eliminatedPublicPlayers.map((p) => (
                      <span
                        key={p.id}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#151B26]/20 bg-white px-2.5 py-1 text-xs font-bold text-slate-600 line-through"
                      >
                        <span>💀 {p.name}</span>
                        {viewRevealOnExit && p.revealedRole && (
                          <span
                            className="no-underline text-[10px] font-black"
                            style={{ color: MAFIA_ROLE_INFO[p.revealedRole].color }}
                          >
                            ({MAFIA_ROLE_INFO[p.revealedRole].label})
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {viewEventLog.length > 0 && (
                <div className="mt-4 rounded-2xl border border-[#151B26]/20 bg-[#F7F4ED] p-4 text-right">
                  <div className="flex items-center gap-1.5 text-xs font-black text-slate-600 mb-2">
                    <History className="h-3.5 w-3.5 text-[#0D7C66]" />
                    سجل أحداث الطاولة
                  </div>
                  <ul className="space-y-1.5 text-xs font-bold text-slate-700">
                    {viewEventLog.slice(0, 6).map((entry, idx) => (
                      <li key={idx} className="leading-relaxed">
                        • {entry}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= 8. GAMEOVER ================= */}
        {viewPhase === 'gameover' && (
          <div className="mx-auto max-w-3xl text-center animate-pop-in">
            <div className="rounded-3xl poster-card p-7 sm:p-9">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border-[1.5px] border-[#151B26] bg-[#0D7C66] text-white">
                <Trophy className="h-9 w-9" />
              </div>
              <h1 className="mt-4 font-display text-3xl sm:text-4xl font-black text-[#151B26]">
                {viewWinningTeam === 'jester'
                  ? `🃏 فاز المخادع «${viewJesterWinnerName}» وحده بعد ما خدع الطاولة!`
                  : viewWinningTeam === 'citizens'
                  ? '🎉 انتصر المواطنون وكشفوا المافيا!'
                  : '🕶️ سيطرت المافيا على الطاولة!'}
              </h1>

              <div className="mt-7 grid grid-cols-2 sm:grid-cols-3 gap-3 text-right">
                {viewPublicPlayers.map((p) => {
                  const r = p.revealedRole || 'citizen';
                  const info = MAFIA_ROLE_INFO[r];
                  return (
                    <div
                      key={p.id}
                      className="flex items-center gap-3 rounded-2xl border-2 p-3"
                      style={{ borderColor: info.border, backgroundColor: info.bg }}
                    >
                      <GulfAvatar character={getCharById(p.characterId)} size={46} className="rounded-xl shrink-0" />
                      <div>
                        <div className="text-sm font-black text-[#151B26]">
                          {p.name} {!p.alive && '💀'}
                        </div>
                        <div className="text-xs font-black" style={{ color: info.color }}>
                          {info.emoji} {info.label}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                {isHost ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setPlayers((prev) => prev.map((p) => ({ ...p, alive: true, ready: !p.clientId })));
                        setPhase('lobby');
                      }}
                      className="btn-mint rounded-xl px-7 py-3 text-sm font-black"
                    >
                      جولة جديدة في نفس الغرفة
                    </button>
                    <button
                      type="button"
                      onClick={handleLeaveOnlineRoom}
                      className="btn-ghost-arena rounded-xl px-6 py-3 text-sm font-black"
                    >
                      العودة للبداية
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={handleLeaveOnlineRoom}
                    className="btn-ghost-arena rounded-xl px-6 py-3 text-sm font-black"
                  >
                    العودة لبداية اللعبة
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Moderator Spoiler Drawer Toggle when Host is Moderator-only in Online Mode */}
        {playMode === 'online' && isHost && hostPlayStyle === 'moderator' && viewPhase !== 'landing' && viewPhase !== 'lobby' && (
          <div className="mt-6 rounded-2xl poster-card p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-[#151B26]">🎙️ أدوات المذيع (كشف الأدوار للمنظم)</span>
              <button
                type="button"
                onClick={() => setShowModSpoilers((v) => !v)}
                className="btn-ghost-arena rounded-xl px-3 py-1.5 text-xs font-black"
              >
                {showModSpoilers ? 'إخفاء الأدوار' : 'إظهار أدوار الجميع للمذيع'}
              </button>
            </div>
            {showModSpoilers && (
              <div className="mt-3 flex flex-wrap gap-2">
                {players.map((p) => (
                  <span
                    key={p.id}
                    className="rounded-lg border px-2.5 py-1 text-xs font-black"
                    style={{
                      backgroundColor: MAFIA_ROLE_INFO[p.role].bg,
                      borderColor: MAFIA_ROLE_INFO[p.role].border,
                      color: MAFIA_ROLE_INFO[p.role].color,
                    }}
                  >
                    {p.name}: {MAFIA_ROLE_INFO[p.role].emoji} {MAFIA_ROLE_INFO[p.role].label}
                    {!p.alive && ' 💀'}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Full Roles & Rules Guide Modal */}
      {rulesModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#151B26]/70 p-4 backdrop-blur-sm"
          onClick={() => setRulesModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-3xl border-2 border-[#151B26] bg-white p-6 shadow-[8px_8px_0px_#0D7C66] animate-pop-in"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-xl font-black text-[#151B26] flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-[#0D7C66]" />
                أدوار وقوانين ليلة الشك
              </h3>
              <button
                type="button"
                onClick={() => setRulesModalOpen(false)}
                className="text-slate-500 hover:text-[#151B26]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-2.5">
              {(Object.keys(MAFIA_ROLE_INFO) as MafiaRole[]).map((key) => {
                const r = MAFIA_ROLE_INFO[key];
                return (
                  <div
                    key={key}
                    className="rounded-xl border-[1.5px] p-3.5"
                    style={{ backgroundColor: r.bg, borderColor: r.border }}
                  >
                    <div className="text-sm font-black" style={{ color: r.color }}>
                      {r.emoji} {r.label}
                    </div>
                    <p className="mt-1 text-xs font-medium leading-relaxed text-slate-700">{r.description}</p>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setRulesModalOpen(false)}
              className="mt-5 w-full btn-mint rounded-xl py-2.5 text-xs font-black"
            >
              فهمت القوانين!
            </button>
          </div>
        </div>
      )}

      {/* Guest Join Modal */}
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
                انضم لغرفة مافيا أونلاين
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
                <label className="block text-xs font-black text-[#151B26] mb-1.5">اسمك على الطاولة</label>
                <input
                  type="text"
                  value={joinName}
                  onChange={(e) => setJoinName(e.target.value)}
                  placeholder="اكتب اسمك هنا"
                  className="w-full rounded-xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] px-4 py-3 text-sm font-black text-[#151B26] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-[#151B26] mb-2">
                  شخصيتك المختارة: <span className="text-[#0D7C66]">{joinChar.name}</span>
                </label>
                <div className="grid grid-cols-6 gap-2">
                  {MAFIA_CHARACTERS.map((char) => {
                    const selected = joinChar.id === char.id;
                    return (
                      <button
                        key={char.id}
                        type="button"
                        onClick={() => {
                          playTone('click');
                          setJoinChar(char);
                        }}
                        className={`relative rounded-xl p-0.5 transition ${
                          selected ? 'ring-2 ring-[#0D7C66] scale-105' : 'opacity-75 hover:opacity-100'
                        }`}
                      >
                        <GulfAvatar character={char} size={48} className="w-full h-auto rounded-lg" />
                        {selected && (
                          <span className="absolute bottom-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#0D7C66] text-white">
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="mt-6">
              <button
                type="submit"
                className="btn-mint w-full inline-flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-black"
              >
                <span>دخول الطاولة أونلاين</span>
                <ArrowLeft className="h-4 w-4" />
              </button>
              <p className="mt-2 text-center text-[11px] font-bold text-slate-500">
                مجاني للضيوف وبدون تسجيل حساب · الأدوار مشفرة وسرية تماماً.
              </p>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
