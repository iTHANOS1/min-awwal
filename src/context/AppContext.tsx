import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { CatalogQuestion } from '../data/catalogs';
import type { LetterQuestion } from '../data/lettersQuestions';

export interface UserProfile {
  name: string;
  phone: string;
  email?: string;
  credits: number;
  joinedAt: string;
}

export interface SavedQARound {
  id: string;
  type: 'qa';
  title: string;
  team1Name: string;
  team2Name: string;
  team1Score: number;
  team2Score: number;
  categoryIds: string[];
  /** Selected 6 questions per catalog snapshotted for this round so resuming keeps exact board */
  boardQuestions?: Record<string, CatalogQuestion[]>;
  answeredIds: string[];
  currentTurn: 1 | 2;
  team1Lifelines: { double: boolean; swap: boolean; hint: boolean };
  team2Lifelines: { double: boolean; swap: boolean; hint: boolean };
  updatedAt: string;
  finished: boolean;
}

export interface SavedLettersRound {
  id: string;
  type: 'letters';
  title: string;
  team1Name: string;
  team2Name: string;
  team1Color: string;
  team2Color: string;
  primaryTimer: number;
  stealTimer: number;
  selectedCategoryIds: string[];
  boardLetters: string[];
  owners: (0 | 1 | 2)[];
  currentTurn: 1 | 2;
  winner: 0 | 1 | 2;
  updatedAt: string;
}

export type SavedRound = SavedQARound | SavedLettersRound;

export interface SupportTicket {
  id: string;
  subject: string;
  category: string;
  message: string;
  status: 'مفتوحة' | 'قيد المراجعة' | 'تم الحل';
  createdAt: string;
  reply?: string;
}

export interface InvoiceRecord {
  id: string;
  packageTitle: string;
  credits: number;
  priceSar: number;
  paymentId?: string;
  gateway?: string;
  createdAt: string;
}

export interface ToastMessage {
  id: string;
  text: string;
  variant: 'success' | 'info' | 'warning' | 'error';
}

interface AppContextValue {
  user: UserProfile | null;
  darkMode: boolean;
  toggleDarkMode: () => void;
  soundEnabled: boolean;
  toggleSound: () => void;
  playTone: (type: 'click' | 'correct' | 'wrong' | 'buzzer' | 'win' | 'tick') => void;
  loginUser: (phone: string, name?: string) => void;
  logoutUser: () => void;
  addCredits: (amount: number, packageTitle: string, priceSar: number, paymentId?: string, gateway?: string) => void;
  spendCredits: (amount: number, reason: string) => boolean;
  savedRounds: SavedRound[];
  saveRound: (round: SavedRound) => void;
  deleteRound: (id: string) => void;
  /** Persistent global anti-repeat tracking across all rounds */
  seenQAIds: string[];
  markQASeen: (ids: string[]) => void;
  resetSeenQA: () => void;
  seenLetterIds: string[];
  markLetterSeen: (ids: string[]) => void;
  resetSeenLetters: () => void;
  tickets: SupportTicket[];
  createTicket: (subject: string, category: string, message: string) => void;
  invoices: InvoiceRecord[];
  customQAQuestions: (CatalogQuestion & { catalogId: string })[];
  addCustomQAQuestion: (q: CatalogQuestion & { catalogId: string }) => void;
  addBulkCustomQAQuestions: (items: (CatalogQuestion & { catalogId: string })[]) => number;
  customLetterQuestions: LetterQuestion[];
  addCustomLetterQuestion: (q: LetterQuestion) => void;
  cookieChoice: string | null;
  setCookieChoice: (choice: string) => void;
  toasts: ToastMessage[];
  showToast: (text: string, variant?: ToastMessage['variant']) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);
const STORAGE_KEY = 'min_awwal_arena_v3';

interface PersistedState {
  user: UserProfile | null;
  darkMode?: boolean;
  soundEnabled: boolean;
  savedRounds: SavedRound[];
  seenQAIds: string[];
  seenLetterIds: string[];
  tickets: SupportTicket[];
  invoices: InvoiceRecord[];
  customQAQuestions: (CatalogQuestion & { catalogId: string })[];
  customLetterQuestions: LetterQuestion[];
  cookieChoice: string | null;
}

function loadState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('min_awwal_arena_v2');
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      return {
        user: parsed.user ?? null,
        darkMode: parsed.darkMode ?? false,
        soundEnabled: parsed.soundEnabled ?? true,
        savedRounds: parsed.savedRounds ?? [],
        seenQAIds: parsed.seenQAIds ?? [],
        seenLetterIds: parsed.seenLetterIds ?? [],
        tickets: parsed.tickets ?? [],
        invoices: parsed.invoices ?? [],
        customQAQuestions: parsed.customQAQuestions ?? [],
        customLetterQuestions: parsed.customLetterQuestions ?? [],
        cookieChoice: parsed.cookieChoice ?? null,
      };
    }
  } catch {
    // ignore
  }
  return {
    user: null,
    darkMode: false,
    soundEnabled: true,
    savedRounds: [],
    seenQAIds: [],
    seenLetterIds: [],
    tickets: [],
    invoices: [],
    customQAQuestions: [],
    customLetterQuestions: [],
    cookieChoice: null,
  };
}

let sharedAudioCtx: AudioContext | null = null;
function getAudioContext(): AudioContext | null {
  try {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!sharedAudioCtx) sharedAudioCtx = new Ctor();
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<PersistedState>(() => loadState());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage errors
    }
  }, [state]);

  useEffect(() => {
    if (state.darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [state.darkMode]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      try {
        const next = JSON.parse(e.newValue) as Partial<PersistedState>;
        setState((prev) => {
          const nextDark = next.darkMode ?? false;
          const nextSound = next.soundEnabled ?? prev.soundEnabled;
          if (nextDark === prev.darkMode && nextSound === prev.soundEnabled) return prev;
          return { ...prev, darkMode: nextDark, soundEnabled: nextSound };
        });
      } catch {
        // ignore storage parse issues
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const toggleDarkMode = useCallback(() => {
    setState((prev) => ({ ...prev, darkMode: !prev.darkMode }));
  }, []);

  const showToast = useCallback((text: string, variant: ToastMessage['variant'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, text, variant }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  /**
   * Warm, light, studio-grade Web Audio chimes (soft sine + mellow filter, gentle ADSR, zero harsh buzz)
   */
  const playTone = useCallback(
    (type: 'click' | 'correct' | 'wrong' | 'buzzer' | 'win' | 'tick') => {
      if (!state.soundEnabled) return;
      const ctx = getAudioContext();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;

        const playSoftNote = (
          freq: number,
          startOffset: number,
          duration: number,
          peakGain: number,
          wave: OscillatorType = 'sine',
          endFreq?: number
        ) => {
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();

          osc.type = wave;
          const t0 = now + startOffset;
          osc.frequency.setValueAtTime(freq, t0);
          if (endFreq) {
            osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + duration);
          }

          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(2200, t0);

          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.linearRampToValueAtTime(peakGain, t0 + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

          osc.connect(filter);
          filter.connect(gain);
          gain.connect(ctx.destination);

          osc.start(t0);
          osc.stop(t0 + duration + 0.02);
        };

        if (type === 'click') {
          // Ultra-light soft glass tap
          playSoftNote(520, 0, 0.045, 0.028, 'sine', 380);
        } else if (type === 'tick') {
          // Subtle soft woodblock clock tick
          playSoftNote(840, 0, 0.032, 0.022, 'sine', 640);
        } else if (type === 'correct') {
          // Warm silky marimba major-9th chime (pleasant & light)
          playSoftNote(523.25, 0, 0.22, 0.055, 'sine');       // C5
          playSoftNote(659.25, 0.065, 0.24, 0.055, 'sine');   // E5
          playSoftNote(783.99, 0.13, 0.34, 0.058, 'sine');    // G5
          playSoftNote(1046.5, 0.18, 0.38, 0.032, 'triangle'); // subtle shimmer C6
        } else if (type === 'wrong') {
          // Gentle muted low double-tone (soft, never harsh)
          playSoftNote(275, 0, 0.16, 0.042, 'sine', 245);
          playSoftNote(220, 0.12, 0.24, 0.04, 'sine', 195);
        } else if (type === 'buzzer') {
          // Warm studio bell notification ding
          playSoftNote(587.33, 0, 0.26, 0.048, 'sine');
          playSoftNote(880, 0.04, 0.3, 0.035, 'triangle');
        } else if (type === 'win') {
          // Soft celebratory harp cascade
          const chord = [523.25, 659.25, 783.99, 987.77, 1046.5];
          chord.forEach((f, idx) => {
            playSoftNote(f, idx * 0.085, 0.42, 0.05, idx % 2 === 0 ? 'sine' : 'triangle');
          });
        }
      } catch {
        // ignore audio policy block
      }
    },
    [state.soundEnabled]
  );

  const toggleSound = useCallback(() => {
    setState((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  }, []);

  const loginUser = useCallback(
    (identifier: string, name?: string) => {
      const isEmail = identifier.includes('@');
      const displayName =
        name?.trim() || (isEmail ? identifier.split('@')[0] : 'لاعب من أول');
      setState((prev) => ({
        ...prev,
        user: {
          name: displayName,
          phone: isEmail ? '' : identifier,
          email: isEmail ? identifier : undefined,
          credits: prev.user ? prev.user.credits : 15,
          joinedAt: new Date().toLocaleDateString('ar-SA'),
        },
      }));
      showToast(`حياك الله يا ${displayName}! رصيدك الترحيبي جاهز في الساحة.`, 'success');
    },
    [showToast]
  );

  const logoutUser = useCallback(() => {
    setState((prev) => ({ ...prev, user: null }));
    showToast('تم تسجيل الخروج بنجاح.', 'info');
  }, [showToast]);

  const addCredits = useCallback(
    (amount: number, packageTitle: string, priceSar: number, paymentId?: string, gateway?: string) => {
      const invoice: InvoiceRecord = {
        id: paymentId || `MA-${Math.floor(100000 + Math.random() * 900000)}`,
        packageTitle,
        credits: amount,
        priceSar,
        paymentId,
        gateway: gateway || 'بوابة ميسّر',
        createdAt: new Date().toLocaleString('ar-SA'),
      };
      setState((prev) => ({
        ...prev,
        user: prev.user
          ? { ...prev.user, credits: prev.user.credits + amount }
          : {
              name: 'لاعب من أول',
              phone: '+966 50 000 0000',
              credits: 15 + amount,
              joinedAt: new Date().toLocaleDateString('ar-SA'),
            },
        invoices: [invoice, ...prev.invoices],
      }));
      showToast(`تم شحن ${packageTitle} (+${amount} جولة) بعد تأكيد الدفع بنجاح!`, 'success');
    },
    [showToast]
  );

  const spendCredits = useCallback(
    (amount: number, reason: string) => {
      if (!state.user) {
        showToast(`بدأت جولة تجريبية مفتوحة (${reason})`, 'info');
        return true;
      }
      if (state.user.credits < amount) {
        showToast('رصيدك غير كافٍ، اشحن باقة عبر الدفع الإلكتروني من صفحة الباقات.', 'warning');
        return false;
      }
      setState((prev) => ({
        ...prev,
        user: prev.user ? { ...prev.user, credits: prev.user.credits - amount } : null,
      }));
      showToast(`تم خصم ${amount} من رصيدك لـ ${reason}`, 'info');
      return true;
    },
    [state.user, showToast]
  );

  const saveRound = useCallback((round: SavedRound) => {
    setState((prev) => {
      const exists = prev.savedRounds.some((r) => r.id === round.id);
      const updated = exists
        ? prev.savedRounds.map((r) => (r.id === round.id ? round : r))
        : [round, ...prev.savedRounds];
      return { ...prev, savedRounds: updated.slice(0, 20) };
    });
  }, []);

  const deleteRound = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        savedRounds: prev.savedRounds.filter((r) => r.id !== id),
      }));
      showToast('تم حذف الجولة من قائمتك.', 'info');
    },
    [showToast]
  );

  const markQASeen = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    setState((prev) => ({
      ...prev,
      seenQAIds: Array.from(new Set([...prev.seenQAIds, ...ids])),
    }));
  }, []);

  const resetSeenQA = useCallback(() => {
    setState((prev) => ({ ...prev, seenQAIds: [] }));
    showToast('تم تصفير سجل الأسئلة المقروءة بنجاح — جميع الأسئلة عادت متاحة!', 'info');
  }, [showToast]);

  const markLetterSeen = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    setState((prev) => ({
      ...prev,
      seenLetterIds: Array.from(new Set([...prev.seenLetterIds, ...ids])),
    }));
  }, []);

  const resetSeenLetters = useCallback(() => {
    setState((prev) => ({ ...prev, seenLetterIds: [] }));
    showToast('تم تصفير سجل أسئلة الحروف بنجاح!', 'info');
  }, [showToast]);

  const createTicket = useCallback(
    (subject: string, category: string, message: string) => {
      const ticket: SupportTicket = {
        id: `HD-${Math.floor(1000 + Math.random() * 9000)}`,
        subject,
        category,
        message,
        status: 'قيد المراجعة',
        createdAt: new Date().toLocaleString('ar-SA'),
        reply: 'استلمنا رسالتك في مركز مساعدة «من أول» وسنتواصل معك بأقرب وقت.',
      };
      setState((prev) => ({ ...prev, tickets: [ticket, ...prev.tickets] }));
      showToast(`تم تسجيل التذكرة ${ticket.id} بنجاح!`, 'success');
    },
    [showToast]
  );

  const addCustomQAQuestion = useCallback(
    (q: CatalogQuestion & { catalogId: string }) => {
      setState((prev) => ({ ...prev, customQAQuestions: [q, ...prev.customQAQuestions] }));
      showToast('تمت إضافة سؤالك بنجاح إلى الكتالوج!', 'success');
    },
    [showToast]
  );

  const addBulkCustomQAQuestions = useCallback(
    (items: (CatalogQuestion & { catalogId: string })[]) => {
      if (items.length === 0) return 0;
      const norm = (t: string) =>
        t
          .replace(/[\u064B-\u065F\u0670]/g, '')
          .replace(/[أإآ]/g, 'ا')
          .replace(/ة/g, 'ه')
          .replace(/ى/g, 'ي')
          .replace(/\s+/g, ' ')
          .trim();

      let addedCount = 0;
      setState((prev) => {
        const existingNorms = new Set(prev.customQAQuestions.map((x) => norm(x.question)));
        const fresh: (CatalogQuestion & { catalogId: string })[] = [];
        for (const item of items) {
          const n = norm(item.question);
          if (!n || existingNorms.has(n)) continue;
          existingNorms.add(n);
          fresh.push(item);
        }
        addedCount = fresh.length;
        return { ...prev, customQAQuestions: [...fresh, ...prev.customQAQuestions] };
      });
      return addedCount;
    },
    []
  );

  const addCustomLetterQuestion = useCallback(
    (q: LetterQuestion) => {
      setState((prev) => ({ ...prev, customLetterQuestions: [q, ...prev.customLetterQuestions] }));
      showToast(`تمت إضافة سؤال لحرف «${q.letter}» في خلية الحروف!`, 'success');
    },
    [showToast]
  );

  const setCookieChoice = useCallback((choice: string) => {
    setState((prev) => ({ ...prev, cookieChoice: choice }));
  }, []);

  return (
    <AppContext.Provider
      value={{
        user: state.user,
        darkMode: !!state.darkMode,
        toggleDarkMode,
        soundEnabled: state.soundEnabled,
        toggleSound,
        playTone,
        loginUser,
        logoutUser,
        addCredits,
        spendCredits,
        savedRounds: state.savedRounds,
        saveRound,
        deleteRound,
        seenQAIds: state.seenQAIds,
        markQASeen,
        resetSeenQA,
        seenLetterIds: state.seenLetterIds,
        markLetterSeen,
        resetSeenLetters,
        tickets: state.tickets,
        createTicket,
        invoices: state.invoices,
        customQAQuestions: state.customQAQuestions,
        addCustomQAQuestion,
        addBulkCustomQAQuestions,
        customLetterQuestions: state.customLetterQuestions,
        addCustomLetterQuestion,
        cookieChoice: state.cookieChoice,
        setCookieChoice,
        toasts,
        showToast,
        dismissToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
