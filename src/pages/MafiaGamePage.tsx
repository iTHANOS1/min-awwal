import React, { useState, useEffect } from 'react';
import {
  Users,
  KeyRound,
  Plus,
  Trash2,
  Copy,
  Check,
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
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { GulfAvatar } from '../components/GulfAvatar';
import {
  MAFIA_CHARACTERS,
  MAFIA_ROLE_INFO,
  MAFIA_MORNING_TWISTS,
  type MafiaCharacter,
  type MafiaRole,
  type MafiaMorningTwist,
} from '../data/mafiaData';
import { useApp } from '../context/AppContext';

interface Player {
  id: string;
  name: string;
  character: MafiaCharacter;
  role: MafiaRole;
  alive: boolean;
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

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export const MafiaGamePage: React.FC = () => {
  const { spendCredits, playTone, showToast } = useApp();

  const [phase, setPhase] = useState<MafiaPhase>('landing');
  const [roomCode, setRoomCode] = useState(() => generateRoomCode());
  const [copiedCode, setCopiedCode] = useState(false);
  const [rulesModalOpen, setRulesModalOpen] = useState(false);

  const [joinModalOpen, setJoinModalOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joinName, setJoinName] = useState('');
  const [joinChar, setJoinChar] = useState<MafiaCharacter>(MAFIA_CHARACTERS[4]);

  // Start with a completely clean table — the user adds every player themselves!
  const [players, setPlayers] = useState<Player[]>([]);
  const [newPlayerName, setNewPlayerName] = useState('');
  const [newPlayerChar, setNewPlayerChar] = useState<MafiaCharacter>(MAFIA_CHARACTERS[0]);

  // Role toggles (8 tactical roles!) + Smart Table Rules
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

  const [revealIdx, setRevealIdx] = useState(0);
  const [roleVisible, setRoleVisible] = useState(false);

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
  const [mayorRevealed, setMayorRevealed] = useState(false);

  // Hunter revenge shot state
  const [hunterContext, setHunterContext] = useState<{
    hunterName: string;
    nextPhaseAfterShot: 'morning' | 'night-mafia';
  } | null>(null);
  const [hunterShotId, setHunterShotId] = useState<string | null>(null);

  const [winningTeam, setWinningTeam] = useState<'citizens' | 'mafia' | 'jester' | null>(null);
  const [jesterWinnerName, setJesterWinnerName] = useState<string>('');

  useEffect(() => {
    if (phase !== 'voting' || timerPaused || discussionSeconds <= 0) return;
    const t = setTimeout(() => {
      setDiscussionSeconds((s) => {
        if (s <= 6 && s > 1) playTone('tick');
        return s - 1;
      });
    }, 1000);
    return () => clearTimeout(t);
  }, [phase, timerPaused, discussionSeconds, playTone]);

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

  const handleHostCreate = () => {
    playTone('click');
    setRoomCode(generateRoomCode());
    setPhase('lobby');
  };

  const handleGuestJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim() || !joinName.trim()) {
      showToast('أدخل رمز الطاولة واسمك أولاً.', 'warning');
      return;
    }
    playTone('correct');
    const code = joinCode.trim().toUpperCase();
    setRoomCode(code);
    const added: Player = {
      id: `guest-${Date.now()}`,
      name: joinName.trim(),
      character: joinChar,
      role: 'citizen',
      alive: true,
    };
    setPlayers((prev) => (prev.length >= 16 ? prev : [added, ...prev]));
    setJoinModalOpen(false);
    setPhase('lobby');
    showToast(`تم انضمامك للطاولة ${code} بشخصية ${joinChar.name}!`, 'success');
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
      },
    ]);
    setNewPlayerName('');
    const nextIdx =
      (MAFIA_CHARACTERS.findIndex((c) => c.id === newPlayerChar.id) + 1) % MAFIA_CHARACTERS.length;
    setNewPlayerChar(MAFIA_CHARACTERS[nextIdx]);
  };

  const removeLobbyPlayer = (id: string) => {
    playTone('click');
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
    const assigned = players.map((p, idx) => ({
      ...p,
      role: shuffledRoles[idx],
      alive: true,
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
    setMayorRevealed(false);
    setHunterContext(null);
    setHunterShotId(null);
    setEventLog([]);
    setTimerPaused(false);
    setWinningTeam(null);
    setJesterWinnerName('');
    setPhase('reveal');
    playTone('buzzer');
  };

  const proceedAfterReveal = () => {
    playTone('click');
    if (revealIdx + 1 < players.length) {
      setRevealIdx((i) => i + 1);
      setRoleVisible(false);
    } else {
      setPhase('night-mafia');
    }
  };

  const finishNightAndResolveMorning = (savedId: string | null) => {
    let nextPlayers = [...players];
    let report = 'مرّت الليلة بهدوء ولم يخرج أحد!';
    let eliminatedHunter: Player | null = null;

    setLastDoctorSaveId(savedId);

    if (mafiaTargetId) {
      const target = players.find((p) => p.id === mafiaTargetId);
      if (mafiaTargetId === savedId && target) {
        report = `🛡️ تدخّل الطبيب بالوقت المناسب وأنقذ «${target.name}» من الهجوم! لم يخرج أحد الليلة.`;
        playTone('correct');
      } else if (target) {
        nextPlayers = players.map((p) => (p.id === mafiaTargetId ? { ...p, alive: false } : p));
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
      silencedId ? nextPlayers.find((p) => p.id === silencedId && p.alive) : null;
    if (silencedTarget) {
      report += `\n🤐 تم إسكات «${silencedTarget.name}» هذه الجولة — ممنوع ينطق بحرف طوال النقاش (بالإشارات فقط)!`;
    }

    const twist = enableMorningTwists
      ? MAFIA_MORNING_TWISTS[(nightNumber - 1 + Math.floor(Math.random() * MAFIA_MORNING_TWISTS.length)) % MAFIA_MORNING_TWISTS.length]
      : null;
    setActiveTwist(twist);

    setPlayers(nextPlayers);
    setMorningReport(report);
    setEventLog((prev) => [`الليلة ${nightNumber}: ${report.replace(/\n/g, ' · ')}`, ...prev]);

    if (eliminatedHunter && nextPlayers.some((p) => p.alive)) {
      setHunterContext({ hunterName: eliminatedHunter.name, nextPhaseAfterShot: 'morning' });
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

  const confirmMafiaKill = () => {
    if (!mafiaTargetId) return;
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
      finishNightAndResolveMorning(null);
    }
  };

  const confirmSilencerPick = () => {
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
      finishNightAndResolveMorning(null);
    }
  };

  const confirmDoctorSave = () => {
    playTone('click');
    const detectiveAlive = players.some((p) => p.alive && p.role === 'detective');
    if (detectiveAlive) {
      setDetectiveInspectId(null);
      setPhase('night-detective');
    } else {
      finishNightAndResolveMorning(doctorSaveId);
    }
  };

  const confirmVoteOut = (skip = false) => {
    let nextPlayers = [...players];
    let votedTarget: Player | undefined;

    if (!skip && voteSelectionId) {
      votedTarget = players.find((p) => p.id === voteSelectionId);
      nextPlayers = players.map((p) => (p.id === voteSelectionId ? { ...p, alive: false } : p));
      if (votedTarget) {
        const roleRevealText = revealRoleOnExit ? ` (دوره: ${MAFIA_ROLE_INFO[votedTarget.role].label})` : ' (الدور مخفي)';
        const voteLog = `اليوم ${nightNumber}: خرج «${votedTarget.name}» بالتصويت${roleRevealText}`;
        setEventLog((prev) => [voteLog, ...prev]);

        // JESTER SOLO VICTORY!
        if (votedTarget.role === 'jester') {
          setPlayers(nextPlayers);
          setVoteSelectionId(null);
          setVoteTallies({});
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
    setSilencedId(null);

    if (votedTarget?.role === 'hunter' && nextPlayers.some((p) => p.alive)) {
      setHunterContext({ hunterName: votedTarget.name, nextPhaseAfterShot: 'night-mafia' });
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

  const confirmHunterShot = () => {
    if (!hunterShotId || !hunterContext) return;
    const victim = players.find((p) => p.id === hunterShotId);
    const nextPlayers = players.map((p) => (p.id === hunterShotId ? { ...p, alive: false } : p));
    setPlayers(nextPlayers);

    if (victim) {
      const msg = `🎯 أطلق الصياد «${hunterContext.hunterName}» طلقته الأخيرة على «${victim.name}» (دوره: ${MAFIA_ROLE_INFO[victim.role].label})!`;
      setEventLog((prev) => [msg, ...prev]);
      setMorningReport((prev) => `${prev}\n${msg}`);
      showToast(msg, victim.role === 'mafia' ? 'success' : 'warning');
      playTone(victim.role === 'mafia' ? 'correct' : 'wrong');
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

  const alivePlayers = players.filter((p) => p.alive);
  const eliminatedPlayers = players.filter((p) => !p.alive);
  const aliveMayor = alivePlayers.find((p) => p.role === 'mayor');
  const silencedAlivePlayer = silencedId ? alivePlayers.find((p) => p.id === silencedId) : null;
  const isNightPhase =
    phase === 'night-mafia' ||
    phase === 'night-silencer' ||
    phase === 'night-doctor' ||
    phase === 'night-detective';

  const adjustPlayerVote = (playerId: string, delta: number) => {
    playTone('click');
    setVoteTallies((prev) => {
      const nextCount = Math.max(0, (prev[playerId] ?? 0) + delta);
      const updated = { ...prev, [playerId]: nextCount };
      // Auto-select highest unique leader
      let maxV = 0;
      let leaders: string[] = [];
      for (const p of alivePlayers) {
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

  const maxVoteCount = Math.max(0, ...alivePlayers.map((p) => voteTallies[p.id] ?? 0));
  const voteLeaders =
    maxVoteCount > 0 ? alivePlayers.filter((p) => (voteTallies[p.id] ?? 0) === maxVoteCount) : [];
  const totalVotesCast = alivePlayers.reduce((s, p) => s + (voteTallies[p.id] ?? 0), 0);

  return (
    <div className={`min-h-screen flex flex-col transition-colors duration-300 ${isNightPhase ? 'bg-[#121826]' : ''}`}>
      <Navbar variant="game" />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 py-8">
        {/* ================= 1. LANDING ================= */}
        {phase === 'landing' && (
          <div className="max-w-4xl mx-auto">
            <div className="text-center mb-10">
              <span className="inline-flex items-center gap-1.5 rounded-lg border-[1.5px] border-[#151B26] bg-[#C4EFE0] px-3.5 py-1 text-xs font-black text-[#0A6656]">
                ٤ إلى ١٦ لاعبًا · ٨ أدوار تكتيكية (مافيا، مُسكت، طبيب، محقق، صياد، عمدة، مخادع، مواطن)
              </span>
              <h1 className="mt-3 font-display text-4xl sm:text-5xl font-black text-[#151B26]">
                ليلة الشك <span className="text-[#D6452D]">(المافيا)</span>
              </h1>
              <p className="mt-2 text-sm font-medium text-slate-600">
                افتح طاولة جديدة كمضيف، أو انضم برمز الطاولة واختر شخصيتك من ١٨ شخصية خليجية.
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

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="rounded-3xl poster-card poster-card-hover p-7 flex flex-col justify-between">
                <div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl border-[1.5px] border-[#151B26] bg-[#0D7C66] text-white">
                    <Users className="h-6 w-6" />
                  </div>
                  <h2 className="mt-5 font-display text-2xl font-black text-[#151B26]">
                    افتح طاولة جديدة (مضيف)
                  </h2>
                  <p className="mt-2 text-sm font-medium leading-relaxed text-slate-600">
                    أنشئ غرفة برمز فوري، أضف اللاعبين بشخصياتهم الخليجية، فعّل الأدوار الخاصة (الطبيب، المحقق، الصياد، المخادع)، وأدِر الليل والنهار بسلاسة.
                  </p>
                </div>
                <div className="mt-7">
                  <button
                    type="button"
                    onClick={handleHostCreate}
                    className="btn-mint w-full rounded-xl py-3.5 text-sm font-black"
                  >
                    إنشاء طاولة مافيا جديدة
                  </button>
                  <p className="mt-2 text-center text-[11px] font-bold text-slate-500">
                    جولة واحدة من الرصيد (أو مفتوحة تجريبياً)
                  </p>
                </div>
              </div>

              <div className="rounded-3xl poster-card poster-card-hover p-7 flex flex-col justify-between">
                <div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl border-[1.5px] border-[#151B26] bg-[#D6452D] text-white">
                    <KeyRound className="h-6 w-6" />
                  </div>
                  <h2 className="mt-5 font-display text-2xl font-black text-[#151B26]">
                    انضم برمز طاولة
                  </h2>
                  <p className="mt-2 text-sm font-medium leading-relaxed text-slate-600">
                    عندك رمز غرفة من المضيف؟ اكتب الرمز، اختر اسمك وشخصيتك المفضلة، وانضم مباشرة للطاولة!
                  </p>
                </div>
                <div className="mt-7">
                  <button
                    type="button"
                    onClick={() => {
                      playTone('click');
                      setJoinModalOpen(true);
                    }}
                    className="btn-coral w-full rounded-xl py-3.5 text-sm font-black"
                  >
                    انضم للطاولة برمز الغرفة
                  </button>
                  <p className="mt-2 text-center text-[11px] font-bold text-slate-500">
                    مجاني للضيوف وبدون تسجيل حساب.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= 2. LOBBY ================= */}
        {phase === 'lobby' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl poster-card p-5">
              <div>
                <div className="text-xs font-bold text-slate-500">رمز الطاولة للمشاركة</div>
                <div className="mt-1 flex items-center gap-3">
                  <span dir="ltr" className="font-mono text-2xl sm:text-3xl font-black tracking-[0.22em] text-[#0D7C66]">
                    {roomCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(roomCode);
                      setCopiedCode(true);
                      showToast('تم نسخ رمز الطاولة!', 'success');
                      setTimeout(() => setCopiedCode(false), 1800);
                    }}
                    className="btn-ghost-arena inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-black"
                  >
                    {copiedCode ? <Check className="h-3.5 w-3.5 text-[#0D7C66]" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedCode ? 'تم النسخ' : 'نسخ'}</span>
                  </button>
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
                <button
                  type="button"
                  onClick={() => setJoinModalOpen(true)}
                  className="btn-ghost-arena rounded-xl px-4 py-2.5 text-xs font-black"
                >
                  انضمام لاعب
                </button>
                <button
                  type="button"
                  onClick={startGame}
                  disabled={players.length < 4}
                  className="btn-mint inline-flex items-center gap-2 rounded-xl px-6 py-2.5 text-sm font-black"
                >
                  <span>وزّع الأدوار وابدأ</span>
                  <ArrowLeft className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 space-y-5">
                <form onSubmit={addLobbyPlayer} className="rounded-2xl poster-card p-5 space-y-4">
                  <h3 className="text-base font-black text-[#151B26]">أضف لاعباً للطاولة ({players.length}/١٦)</h3>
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
                    إضافة اللاعب
                  </button>
                </form>

                {/* Expanded 6-Role Settings */}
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
                    { label: '👑 العمدة (يكشف لقبه ليصبح صوته ×٢ في التصويت)', val: enableMayor, set: setEnableMayor },
                    { label: '🤐 المُسْكِت — حليف المافيا (يمنع لاعباً من الكلام صباحاً)', val: enableSilencer, set: setEnableSilencer },
                    { label: '🃏 المخادع / الجوكر (يفوز وحده لو أخرجوه بالتصويت)', val: enableJester, set: setEnableJester },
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
                      <span>👁️ كشف دور اللاعب فور خروجه (أوقفه لغموض أعلى!)</span>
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

              <div className="lg:col-span-7 rounded-2xl poster-card p-5">
                <h3 className="text-base font-black text-[#151B26] mb-4">
                  اللاعبون على الطاولة ({players.length})
                </h3>
                {players.length === 0 ? (
                  <div className="rounded-2xl border-2 border-dashed border-[#151B26]/20 bg-[#F7F4ED] p-10 text-center">
                    <Users className="mx-auto h-10 w-10 text-[#0D7C66] opacity-80" />
                    <div className="mt-3 text-sm font-black text-[#151B26]">
                      الطاولة جاهزة وبانتظار لاعبيك!
                    </div>
                    <p className="mt-1.5 text-xs font-medium text-slate-600 max-w-sm mx-auto">
                      أضف أسماء أصدقائك بنفسك من النموذج بجانبك (٤ لاعبين على الأقل) أو شارك معهم رمز الطاولة للانضمام.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {players.map((p) => (
                      <div
                        key={p.id}
                        className="relative flex flex-col items-center rounded-2xl border border-[#151B26]/20 bg-[#F7F4ED] p-3.5 text-center"
                      >
                        <button
                          type="button"
                          onClick={() => removeLobbyPlayer(p.id)}
                          className="absolute top-2 left-2 text-slate-400 hover:text-[#D6452D] transition"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                        <GulfAvatar character={p.character} size={58} className="rounded-xl" />
                        <div className="mt-2 text-sm font-black text-[#151B26]">{p.name}</div>
                        <div className="text-[11px] font-bold text-slate-500">{p.character.name}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================= 3. PRIVATE ROLE REVEAL ================= */}
        {phase === 'reveal' && players[revealIdx] && (
          <div className="mx-auto max-w-md text-center animate-pop-in">
            <div className="rounded-3xl poster-card p-7">
              <div className="inline-block rounded-lg border border-[#151B26]/20 bg-[#F7F4ED] px-3 py-1 text-xs font-black text-slate-600">
                اللاعب {revealIdx + 1} من {players.length}
              </div>

              <div className="mt-4 flex justify-center">
                <GulfAvatar character={players[revealIdx].character} size={86} className="rounded-2xl ring-2 ring-[#0D7C66]" />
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
                    onClick={proceedAfterReveal}
                    className="btn-coral w-full rounded-xl py-3.5 text-sm font-black"
                  >
                    {revealIdx + 1 < players.length ? 'أخفِ الدور ومرّر للتالي' : 'ابدأ الليلة الأولى 🌙'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================= 4. NIGHT PHASES (Calm Atmospheric Night Slate) ================= */}
        {phase === 'night-mafia' && (
          <div className="mx-auto max-w-3xl animate-pop-in">
            <div className="rounded-3xl border-2 border-rose-400/40 bg-[#1B2233] p-6 sm:p-8 text-center shadow-2xl">
              <div className="inline-flex items-center gap-2 rounded-full bg-rose-500/20 border border-rose-400/40 px-4 py-1 text-xs font-black text-rose-200">
                <Moon className="h-4 w-4" />
                الليلة {nightNumber} · دور المافيا
              </div>
              <h2 className="mt-3 font-display text-2xl sm:text-3xl font-black text-white">
                تصحى المافيا بصمت وتختار هدفها
              </h2>
              <div className="mt-3 mx-auto max-w-xl rounded-xl border border-rose-400/25 bg-white/5 px-4 py-2 text-xs font-bold text-rose-100/90 flex items-center justify-center gap-2">
                <Mic className="h-3.5 w-3.5 text-rose-300 shrink-0" />
                <span>نص المذيع: «الجميع يغمض عيونه الآن... يا مافيا اصحوا بصمت وأشيروا لهدفكم الليلة!»</span>
              </div>

              <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {alivePlayers.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      playTone('click');
                      setMafiaTargetId(p.id);
                    }}
                    className={`flex flex-col items-center rounded-2xl border-2 p-3.5 transition ${
                      mafiaTargetId === p.id
                        ? 'border-rose-400 bg-rose-500/25 scale-105'
                        : 'border-white/15 bg-[#121826] hover:border-rose-300/60'
                    }`}
                  >
                    <GulfAvatar character={p.character} size={56} className="rounded-xl" />
                    <span className="mt-2 text-sm font-extrabold text-white">{p.name}</span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={!mafiaTargetId}
                onClick={confirmMafiaKill}
                className="mt-7 btn-coral inline-flex items-center gap-2 rounded-xl px-8 py-3.5 text-sm font-black"
              >
                <Skull className="h-4 w-4" />
                تأكيد اختيار المافيا
              </button>
            </div>
          </div>
        )}

        {phase === 'night-silencer' && (
          <div className="mx-auto max-w-3xl animate-pop-in">
            <div className="rounded-3xl border-2 border-pink-400/40 bg-[#251526] p-6 sm:p-8 text-center shadow-2xl">
              <div className="inline-flex items-center gap-2 rounded-full bg-pink-500/20 border border-pink-400/40 px-4 py-1 text-xs font-black text-pink-200">
                <MicOff className="h-4 w-4" />
                الليلة {nightNumber} · دور المُسْكِت
              </div>
              <h2 className="mt-3 font-display text-2xl sm:text-3xl font-black text-white">
                يصحى المُسْكِت... من تمنعه من الكلام غداً؟
              </h2>
              <div className="mt-3 mx-auto max-w-xl rounded-xl border border-pink-400/25 bg-white/5 px-4 py-2 text-xs font-bold text-pink-100/90 flex items-center justify-center gap-2">
                <Mic className="h-3.5 w-3.5 text-pink-300 shrink-0" />
                <span>نص المذيع: «تنام المافيا... يصحى المُسْكِت الآن ويشير للاعب الذي سيصمت طوال نقاش الصباح!»</span>
              </div>

              <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {alivePlayers.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      playTone('click');
                      setSilencedId(p.id);
                    }}
                    className={`flex flex-col items-center rounded-2xl border-2 p-3.5 transition ${
                      silencedId === p.id
                        ? 'border-pink-400 bg-pink-500/25 scale-105'
                        : 'border-white/15 bg-[#121826] hover:border-pink-300/60'
                    }`}
                  >
                    <GulfAvatar character={p.character} size={56} className="rounded-xl" />
                    <span className="mt-2 text-sm font-extrabold text-white">{p.name}</span>
                  </button>
                ))}
              </div>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={!silencedId}
                  onClick={confirmSilencerPick}
                  className="btn-coral inline-flex items-center gap-2 rounded-xl px-8 py-3.5 text-sm font-black"
                >
                  <MicOff className="h-4 w-4" />
                  تأكيد إسكات اللاعب
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSilencedId(null);
                    confirmSilencerPick();
                  }}
                  className="rounded-xl border border-white/25 bg-white/10 px-5 py-3.5 text-xs font-black text-white hover:bg-white/20 transition"
                >
                  تخطي هذه الليلة
                </button>
              </div>
            </div>
          </div>
        )}

        {phase === 'night-doctor' && (
          <div className="mx-auto max-w-3xl animate-pop-in">
            <div className="rounded-3xl border-2 border-emerald-400/40 bg-[#142529] p-6 sm:p-8 text-center shadow-2xl">
              <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-4 py-1 text-xs font-black text-emerald-200">
                <Shield className="h-4 w-4" />
                الليلة {nightNumber} · دور الطبيب
              </div>
              <h2 className="mt-3 font-display text-2xl sm:text-3xl font-black text-white">
                يصحى الطبيب... من تحمي هذه الليلة؟
              </h2>
              <div className="mt-3 mx-auto max-w-xl rounded-xl border border-emerald-400/25 bg-white/5 px-4 py-2 text-xs font-bold text-emerald-100/90 flex items-center justify-center gap-2">
                <Mic className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                <span>نص المذيع: «تنام المافيا... يصحى الطبيب بصمت ويشير لمن يريد حمايته الليلة!»</span>
              </div>
              {lastDoctorSaveId && (
                <p className="mt-1 text-xs text-emerald-200/80">
                  قاعدة العدالة: لا يمكن حماية نفس الشخص الذي حميته الليلة الماضية.
                </p>
              )}

              <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {alivePlayers.map((p) => {
                  const locked = p.id === lastDoctorSaveId;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={locked}
                      onClick={() => {
                        playTone('click');
                        setDoctorSaveId(p.id);
                      }}
                      className={`flex flex-col items-center rounded-2xl border-2 p-3.5 transition ${
                        locked
                          ? 'border-white/5 bg-[#0F1720] opacity-35 cursor-not-allowed'
                          : doctorSaveId === p.id
                          ? 'border-emerald-400 bg-emerald-500/25 scale-105'
                          : 'border-white/15 bg-[#121826] hover:border-emerald-300/60'
                      }`}
                    >
                      <GulfAvatar character={p.character} size={56} className="rounded-xl" />
                      <span className="mt-2 text-sm font-extrabold text-white">{p.name}</span>
                      {locked && <span className="text-[10px] text-slate-400">حُمي بالأمس</span>}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={!doctorSaveId}
                onClick={confirmDoctorSave}
                className="mt-7 btn-mint inline-flex items-center gap-2 rounded-xl px-8 py-3.5 text-sm font-black"
              >
                <Shield className="h-4 w-4" />
                تأكيد الحماية
              </button>
            </div>
          </div>
        )}

        {phase === 'night-detective' && (
          <div className="mx-auto max-w-3xl animate-pop-in">
            <div className="rounded-3xl border-2 border-amber-400/45 bg-[#221F18] p-6 sm:p-8 text-center shadow-2xl">
              <div className="inline-flex items-center gap-2 rounded-full bg-amber-500/20 border border-amber-400/40 px-4 py-1 text-xs font-black text-amber-200">
                <Search className="h-4 w-4" />
                الليلة {nightNumber} · دور المحقق
              </div>
              <h2 className="mt-3 font-display text-2xl sm:text-3xl font-black text-white">
                يصحى المحقق... اختر لاعباً لفحص هويته
              </h2>
              <div className="mt-3 mx-auto max-w-xl rounded-xl border border-amber-400/25 bg-white/5 px-4 py-2 text-xs font-bold text-amber-100/90 flex items-center justify-center gap-2">
                <Mic className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                <span>نص المذيع: «ينام الطبيب... يصحى المحقق الآن ويختار مشتبهاً لفحص هويته بسرية!»</span>
              </div>

              <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {alivePlayers.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    disabled={Boolean(detectiveInspectId)}
                    onClick={() => {
                      playTone('buzzer');
                      setDetectiveInspectId(p.id);
                    }}
                    className={`flex flex-col items-center rounded-2xl border-2 p-3.5 transition ${
                      detectiveInspectId === p.id
                        ? 'border-amber-400 bg-amber-500/25 scale-105'
                        : 'border-white/15 bg-[#121826] hover:border-amber-300/60 disabled:opacity-45'
                    }`}
                  >
                    <GulfAvatar character={p.character} size={56} className="rounded-xl" />
                    <span className="mt-2 text-sm font-extrabold text-white">{p.name}</span>
                  </button>
                ))}
              </div>

              {detectiveInspectId &&
                (() => {
                  const target = players.find((p) => p.id === detectiveInspectId);
                  if (!target) return null;
                  const isMafia = MAFIA_ROLE_INFO[target.role].team === 'mafia';
                  return (
                    <div
                      className={`mt-6 rounded-2xl border-2 p-4 animate-pop-in ${
                        isMafia
                          ? 'border-rose-400 bg-rose-500/20 text-rose-100'
                          : 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
                      }`}
                    >
                      <div className="text-lg font-black">
                        نتيجة الفحص عن «{target.name}»:{' '}
                        {isMafia ? '🚨 نعم! من صف عصابة المافيا!' : '✅ بريء (ليس من المافيا)'}
                      </div>
                    </div>
                  );
                })()}

              <button
                type="button"
                disabled={!detectiveInspectId}
                onClick={() => finishNightAndResolveMorning(doctorSaveId)}
                className="mt-7 btn-mint inline-flex items-center gap-2 rounded-xl px-8 py-3.5 text-sm font-black"
              >
                <Sun className="h-4 w-4" />
                إعلان شروق الصباح
              </button>
            </div>
          </div>
        )}

        {/* ================= 5. HUNTER LAST REVENGE SHOT ================= */}
        {phase === 'hunter-shot' && hunterContext && (
          <div className="mx-auto max-w-3xl animate-pop-in">
            <div className="rounded-3xl poster-card p-6 sm:p-8 text-center">
              <div className="inline-flex items-center gap-2 rounded-lg border border-[#151B26] bg-[#EFF6FF] px-4 py-1 text-xs font-black text-[#1E40AF]">
                <Crosshair className="h-4 w-4" />
                طلقة الصياد الأخيرة!
              </div>
              <h2 className="mt-3 font-display text-2xl sm:text-3xl font-black text-[#151B26]">
                خرج الصياد «{hunterContext.hunterName}» — اختر من تأخذه معك!
              </h2>

              <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {alivePlayers.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      playTone('click');
                      setHunterShotId(p.id);
                    }}
                    className={`flex flex-col items-center rounded-2xl border-2 p-3.5 transition ${
                      hunterShotId === p.id
                        ? 'border-[#1E40AF] bg-[#EFF6FF] shadow-[4px_4px_0px_#151B26] scale-105'
                        : 'border-[#151B26]/20 bg-[#F7F4ED] hover:border-[#151B26]'
                    }`}
                  >
                    <GulfAvatar character={p.character} size={56} className="rounded-xl" />
                    <span className="mt-2 text-sm font-black text-[#151B26]">{p.name}</span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={!hunterShotId}
                onClick={confirmHunterShot}
                className="mt-7 btn-coral inline-flex items-center gap-2 rounded-xl px-8 py-3.5 text-sm font-black"
              >
                <Crosshair className="h-4 w-4" />
                إطلاق الطلقة الأخيرة
              </button>
            </div>
          </div>
        )}

        {/* ================= 6. MORNING ================= */}
        {phase === 'morning' && (
          <div className="mx-auto max-w-xl text-center animate-pop-in">
            <div className="rounded-3xl poster-card p-8">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border-[1.5px] border-[#151B26] bg-[#FEF3DC] text-[#B45309]">
                <Sun className="h-9 w-9" />
              </div>
              <h2 className="mt-4 font-display text-3xl font-black text-[#151B26]">
                صباح اليوم {nightNumber}
              </h2>
              <p className="mt-4 whitespace-pre-line rounded-2xl border-[1.5px] border-[#151B26] bg-[#F7F4ED] p-5 text-base font-black leading-relaxed text-[#151B26]">
                {morningReport}
              </p>

              {activeTwist && (
                <div className="mt-4 rounded-2xl border-2 border-[#D97706] bg-[#FEF3DC] p-4 text-right shadow-[3px_3px_0px_#151B26]">
                  <div className="flex items-center gap-2 text-xs font-black text-[#92400E]">
                    <Zap className="h-4 w-4 text-[#D97706] shrink-0" />
                    <span>
                      حدث الطاولة المفاجئ: {activeTwist.emoji} {activeTwist.title}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-bold leading-relaxed text-[#78350F]">
                    {activeTwist.desc}
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  playTone('click');
                  setDiscussionSeconds(activeTwist?.durationOverrideSec ?? defaultDiscussionSec);
                  setTimerPaused(false);
                  setVoteSelectionId(null);
                  setVoteTallies({});
                  setPhase('voting');
                }}
                className="mt-7 btn-coral inline-flex items-center gap-2 rounded-xl px-8 py-3.5 text-sm font-black"
              >
                <Vote className="h-4 w-4" />
                ابدأ النقاش والتصويت
              </button>
            </div>
          </div>
        )}

        {/* ================= 7. VOTING & DISCUSSION (Live Tally + Mayor x2 + Graveyard Strip) ================= */}
        {phase === 'voting' && (
          <div className="mx-auto max-w-4xl animate-pop-in space-y-5">
            <div className="rounded-3xl poster-card p-6 sm:p-8 text-center">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <span className="inline-flex items-center gap-2 rounded-lg border border-[#151B26] bg-[#E6F7F2] px-3.5 py-1 text-xs font-black text-[#0A6656]">
                  <Vote className="h-4 w-4" />
                  النقاش والتصويت · اليوم {nightNumber} · الأحياء ({alivePlayers.length}) · الأصوات ({totalVotesCast})
                </span>
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-xl border-[1.5px] border-[#151B26] px-3 py-1 text-sm font-black ${
                      discussionSeconds <= 15
                        ? 'bg-[#D6452D] text-white animate-pulse'
                        : 'bg-[#F7F4ED] text-[#151B26]'
                    }`}
                  >
                    <Clock className="h-4 w-4" />
                    {discussionSeconds} ثانية
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      playTone('click');
                      setTimerPaused((p) => !p);
                    }}
                    className="btn-ghost-arena rounded-xl p-1.5"
                    title={timerPaused ? 'استئناف' : 'إيقاف مؤقت'}
                  >
                    {timerPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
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
                </div>
              </div>

              {/* Active Twist & Silenced Player Notices */}
              {(activeTwist || silencedAlivePlayer) && (
                <div className="mb-4 flex flex-wrap items-center justify-center gap-2">
                  {activeTwist && (
                    <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#D97706] bg-[#FEF3DC] px-3 py-1.5 text-xs font-black text-[#92400E]">
                      <Zap className="h-3.5 w-3.5 text-[#D97706]" />
                      {activeTwist.emoji} {activeTwist.title}: {activeTwist.desc}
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
                سجّل أصوات الطاولة بزرّي (+ / -) تحت كل لاعب أو اختر المشتبه به مباشرة
              </p>

              {/* Mayor ×2 Reveal Action */}
              {aliveMayor && (
                <div className="mt-4 flex justify-center">
                  {!mayorRevealed ? (
                    <button
                      type="button"
                      onClick={() => {
                        playTone('buzzer');
                        setMayorRevealed(true);
                        setEventLog((prev) => [
                          `👑 كشف «${aliveMayor.name}» هويته كعمدة الطاولة! صوته يُحسب بصوتين (×٢) في التصويت!`,
                          ...prev,
                        ]);
                        showToast(
                          `👑 «${aliveMayor.name}» هو العمدة! أضف صوته كـ (+٢) ضد من يصوّت له!`,
                          'success'
                        );
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border-[1.5px] border-[#0D7C66] bg-[#E6F7F2] px-4 py-2 text-xs font-black text-[#0A6656] shadow-[2px_2px_0px_#151B26] hover:bg-[#C4EFE0] transition"
                    >
                      <Crown className="h-4 w-4 text-[#D97706]" />
                      كشف هوية العمدة علناً (قوة الصوت ×٢)
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#0D7C66] bg-[#E6F7F2] px-4 py-1.5 text-xs font-black text-[#0A6656]">
                      <Crown className="h-4 w-4 text-[#D97706]" />
                      العمدة المكشوف: «{aliveMayor.name}» (صوته يساوي صوتَين ×٢)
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

              <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {alivePlayers.map((p) => {
                  const vCount = voteTallies[p.id] ?? 0;
                  const isLeader = maxVoteCount > 0 && vCount === maxVoteCount;
                  const isSelected = voteSelectionId === p.id;
                  const isSilenced = silencedId === p.id;
                  const isKnownMayor = mayorRevealed && p.role === 'mayor';
                  return (
                    <div
                      key={p.id}
                      onClick={() => {
                        playTone('click');
                        setVoteSelectionId(p.id);
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => e.key === 'Enter' && setVoteSelectionId(p.id)}
                      className={`relative cursor-pointer flex flex-col items-center rounded-2xl border-2 p-3.5 transition ${
                        isSelected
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
                        <span className="absolute top-1.5 left-1.5 rounded-full bg-amber-400 p-1 text-[#151B26] border border-[#151B26]" title="العمدة">
                          <Crown className="h-3 w-3" />
                        </span>
                      )}
                      <GulfAvatar character={p.character} size={56} className="rounded-xl" />
                      <span className="mt-2 text-sm font-black text-[#151B26]">{p.name}</span>

                      {/* Live +/- Vote Counter */}
                      <div
                        className="mt-2.5 flex items-center gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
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
                    </div>
                  );
                })}
              </div>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={!voteSelectionId}
                  onClick={() => confirmVoteOut(false)}
                  className="btn-coral rounded-xl px-7 py-3 text-sm font-black"
                >
                  {voteSelectionId
                    ? `إخراج «${alivePlayers.find((p) => p.id === voteSelectionId)?.name ?? ''}» بالتصويت`
                    : 'اختر لاعباً للإخراج'}
                </button>
                <button
                  type="button"
                  onClick={() => confirmVoteOut(true)}
                  className="btn-ghost-arena rounded-xl px-6 py-3 text-xs font-black"
                >
                  تخطي التصويت (بدون إخراج)
                </button>
              </div>

              {/* Eliminated Graveyard Strip */}
              {eliminatedPlayers.length > 0 && (
                <div className="mt-6 rounded-2xl border border-[#151B26]/15 bg-[#F7F4ED] p-3.5 text-right">
                  <div className="text-[11px] font-black text-slate-500 mb-2">
                    🪦 الخارجون من الطاولة ({eliminatedPlayers.length}):
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {eliminatedPlayers.map((p) => (
                      <span
                        key={p.id}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#151B26]/20 bg-white px-2.5 py-1 text-xs font-bold text-slate-600 line-through"
                      >
                        <span>💀 {p.name}</span>
                        {revealRoleOnExit && (
                          <span className="no-underline text-[10px] font-black" style={{ color: MAFIA_ROLE_INFO[p.role].color }}>
                            ({MAFIA_ROLE_INFO[p.role].label})
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {eventLog.length > 0 && (
                <div className="mt-4 rounded-2xl border border-[#151B26]/20 bg-[#F7F4ED] p-4 text-right">
                  <div className="flex items-center gap-1.5 text-xs font-black text-slate-600 mb-2">
                    <History className="h-3.5 w-3.5 text-[#0D7C66]" />
                    سجل أحداث الطاولة
                  </div>
                  <ul className="space-y-1.5 text-xs font-bold text-slate-700">
                    {eventLog.slice(0, 6).map((entry, idx) => (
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
        {phase === 'gameover' && (
          <div className="mx-auto max-w-3xl text-center animate-pop-in">
            <div className="rounded-3xl poster-card p-7 sm:p-9">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border-[1.5px] border-[#151B26] bg-[#0D7C66] text-white">
                <Trophy className="h-9 w-9" />
              </div>
              <h1 className="mt-4 font-display text-3xl sm:text-4xl font-black text-[#151B26]">
                {winningTeam === 'jester'
                  ? `🃏 فاز المخادع «${jesterWinnerName}» وحده بعد ما خدع الطاولة!`
                  : winningTeam === 'citizens'
                  ? '🎉 انتصر المواطنون وكشفوا المافيا!'
                  : '🕶️ سيطرت المافيا على الطاولة!'}
              </h1>

              <div className="mt-7 grid grid-cols-2 sm:grid-cols-3 gap-3 text-right">
                {players.map((p) => {
                  const info = MAFIA_ROLE_INFO[p.role];
                  return (
                    <div
                      key={p.id}
                      className="flex items-center gap-3 rounded-2xl border-2 p-3"
                      style={{ borderColor: info.border, backgroundColor: info.bg }}
                    >
                      <GulfAvatar character={p.character} size={46} className="rounded-xl shrink-0" />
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
                <button type="button" onClick={() => setPhase('lobby')} className="btn-mint rounded-xl px-7 py-3 text-sm font-black">
                  جولة جديدة
                </button>
                <button type="button" onClick={() => setPhase('landing')} className="btn-ghost-arena rounded-xl px-6 py-3 text-sm font-black">
                  العودة للبداية
                </button>
              </div>
            </div>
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
              <button type="button" onClick={() => setRulesModalOpen(false)} className="text-slate-500 hover:text-[#151B26]">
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
            <button type="button" onClick={() => setRulesModalOpen(false)} className="mt-5 w-full btn-mint rounded-xl py-2.5 text-xs font-black">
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
              <h2 className="font-display text-xl font-black text-[#151B26]">انضم للطاولة</h2>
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
                <label className="block text-xs font-black text-[#151B26] mb-1.5">رمز الطاولة</label>
                <input
                  type="text"
                  dir="ltr"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="M N A 2 3 4"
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
                <span>دخول الطاولة</span>
                <ArrowLeft className="h-4 w-4" />
              </button>
              <p className="mt-2 text-center text-[11px] font-bold text-slate-500">
                مجاني للضيوف وبدون تسجيل.
              </p>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
