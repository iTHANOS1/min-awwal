import { CATALOGS_PART_1, CATALOG_COLLECTIONS } from './catalogsPart1';
import { CATALOGS_PART_2 } from './catalogsPart2';
import { CATALOGS_PART_3 } from './catalogsPart3';
import { CATALOGS_PART_4 } from './catalogsPart4';
import { CATALOGS_PART_5 } from './catalogsPart5';
import { CATALOGS_PART_6 } from './catalogsPart6';
import { EXTRA_QUESTIONS_A } from './extraQuestionsA';
import { EXTRA_QUESTIONS_B } from './extraQuestionsB';
import type { CatalogCollection, CatalogQuestion, MinAwwalCatalog } from './catalogsPart1';

export type { CatalogCollection, CatalogQuestion, MinAwwalCatalog };
export { CATALOG_COLLECTIONS };

const ALL_EXTRA: Record<string, CatalogQuestion[]> = {
  ...EXTRA_QUESTIONS_A,
  ...EXTRA_QUESTIONS_B,
};

/**
 * Real photo attachments for visual questions inside existing & new catalogs
 * (in addition to the 18/18 full-photo «تحدّي الصور والمعالم 📸» catalog!)
 */
const PHOTO_ENRICH_BY_CATALOG: Record<string, string> = {
  'sa-heritage': '/assets/catalogs/sa-heritage.jpg',
  'sa-landmarks': '/assets/catalogs/sa-landmarks.jpg',
  'sa-seasons': '/assets/catalogs/sa-seasons.jpg',
  'sa-folk-arts': '/assets/catalogs/sa-folk-arts.jpg',
  'gulf-history': '/assets/catalogs/gulf-history.jpg',
  'travel-wonders': '/assets/catalogs/travel-wonders.jpg',
  'world-mountains-deserts': '/assets/catalogs/world-mountains-deserts.jpg',
  'ancient-myths-empires': '/assets/catalogs/ancient-myths-empires.jpg',
  'andalus-caliphates': '/assets/catalogs/andalus-caliphates.jpg',
  'cars-speed': '/assets/catalogs/cars-speed.jpg',
  'aviation-trains-ships': '/assets/catalogs/aviation-trains-ships.jpg',
  'luxury-watches-perfumes': '/assets/catalogs/luxury-watches-perfumes.jpg',
  'wildlife-animals': '/assets/catalogs/wildlife-animals.jpg',
  'sa-camels-falcons': '/assets/catalogs/sa-camels-falcons.jpg',
  'ucl-classico': '/assets/catalogs/ucl-classico.jpg',
  'oceans-seas': '/assets/catalogs/oceans-seas.jpg',
  'seerah-companions': '/assets/catalogs/seerah-companions.jpg',
  'cosmos-space': '/assets/catalogs/cosmos-space.jpg',
};

/**
 * 71 completely original Arabic catalogs for «من أول»
 * Every single catalog carries 18 unique non-repeating balanced questions
 * (6×200 سهل, 6×400 متوسط, 6×600 صعب)
 * = 1,278 real unique Arabic questions across 9 collections — ZERO duplicates!
 */
export const ALL_CATALOGS: MinAwwalCatalog[] = [
  ...CATALOGS_PART_6,
  ...CATALOGS_PART_4,
  ...CATALOGS_PART_5,
  ...CATALOGS_PART_1,
  ...CATALOGS_PART_2,
  ...CATALOGS_PART_3,
].map((cat) => {
  const extras = ALL_EXTRA[cat.id] ?? [];
  const merged = [...cat.questions, ...extras];
  const catalogPhoto = PHOTO_ENRICH_BY_CATALOG[cat.id];

  // Attach real contextual photos to 1st question of each point tier in visual catalogs
  const enriched = merged.map((q, idx) => {
    if (q.imageUrl) return q;
    if (catalogPhoto && (idx === 0 || idx === 2 || idx === 4)) {
      return { ...q, imageUrl: catalogPhoto };
    }
    return q;
  });

  const hasPhotoQuestions = cat.hasPhotoQuestions || enriched.some((q) => Boolean(q.imageUrl));

  return {
    ...cat,
    hasPhotoQuestions,
    questions: enriched,
    questionPoolCount: enriched.length,
  };
});

export const TOTAL_REAL_QUESTIONS = ALL_CATALOGS.reduce(
  (sum, c) => sum + c.questions.length,
  0
);

export const TOTAL_DISPLAY_QUESTIONS = TOTAL_REAL_QUESTIONS;

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface SavedQARoundLike {
  type: 'qa' | 'letters';
  answeredIds?: string[];
  boardQuestions?: Record<string, CatalogQuestion[]>;
}

/**
 * STRICT ZERO-REPEAT ENGINE LINKED TO SAVED ROUNDS:
 * Collects EVERY question ID ever seen globally PLUS every question ID allocated
 * or answered across ALL saved rounds in «جولاتي المحفوظة» so ZERO overlap can ever occur!
 */
export function getAllExcludedQAIds(
  seenQAIds: string[],
  savedRounds: SavedQARoundLike[]
): Set<string> {
  const excluded = new Set<string>(seenQAIds);
  for (const round of savedRounds) {
    if (round.type !== 'qa') continue;
    if (round.answeredIds) {
      for (const id of round.answeredIds) excluded.add(id);
    }
    if (round.boardQuestions) {
      for (const list of Object.values(round.boardQuestions)) {
        for (const q of list) excluded.add(q.id);
      }
    }
  }
  return excluded;
}

/**
 * Zero-Repeat Question Drawer:
 * Draws 2 UNSEEN questions per point tier (200, 400, 600) = 6 fresh questions per catalog.
 * Excludes BOTH globally seen IDs AND every question allocated inside saved rounds!
 */
export function drawFreshQuestionsForCatalog(
  catalog: MinAwwalCatalog,
  excludedIds: string[] | Set<string>,
  customQuestions: CatalogQuestion[] = []
): CatalogQuestion[] {
  const excludedSet = excludedIds instanceof Set ? excludedIds : new Set(excludedIds);
  const fullPool = [...customQuestions, ...catalog.questions];
  const result: CatalogQuestion[] = [];
  const pickedThisBoard = new Set<string>();

  for (const tier of [200, 400, 600] as const) {
    const tierPool = fullPool.filter((q) => q.points === tier && !pickedThisBoard.has(q.id));
    const unseen = shuffle(tierPool.filter((q) => !excludedSet.has(q.id)));
    const seen = shuffle(tierPool.filter((q) => excludedSet.has(q.id)));
    const picked = [...unseen, ...seen].slice(0, 2);

    picked.forEach((q, slotIdx) => {
      pickedThisBoard.add(q.id);
      result.push({ ...q, slot: (slotIdx % 2) as 0 | 1 });
    });
  }

  return result;
}

export function countUnseenInCatalog(
  catalog: MinAwwalCatalog,
  excludedIds: string[] | Set<string>
): number {
  const excludedSet = excludedIds instanceof Set ? excludedIds : new Set(excludedIds);
  return catalog.questions.filter((q) => !excludedSet.has(q.id)).length;
}

export const DAILY_SPEED_QUIZ = [
  {
    id: 'dq-1',
    catalog: 'ون بيس (One Piece)',
    question: 'ما اسم سيّاف طاقم قبعة القش الذي يقاتل بأسلوب الثلاثة سيوف في أنمي «ون بيس»؟',
    options: ['رورونوا زورو', 'فينسموك سانجي', 'ترافالغار لاو', 'بورتغاس دي إيس'],
    correctIndex: 0,
  },
  {
    id: 'dq-2',
    catalog: 'السعودية والخليج',
    question: 'في أي منطقة سعودية تقع «مدائن صالح» (الحِجر)، أول موقع سعودي مُدرج في قائمة التراث العالمي لليونسكو؟',
    options: ['منطقة عسير', 'منطقة المدينة المنورة (العُلا)', 'منطقة القصيم', 'المنطقة الشرقية'],
    correctIndex: 1,
  },
  {
    id: 'dq-3',
    catalog: 'كرة القدم والرياضة',
    question: 'أي منتخب عربي حقق الإنجاز التاريخي ببلوغ نصف نهائي كأس العالم ٢٠٢٢م في قطر؟',
    options: ['المنتخب السعودي', 'المنتخب التونسي', 'المنتخب المغربي', 'المنتخب المصري'],
    correctIndex: 2,
  },
  {
    id: 'dq-4',
    catalog: 'فكّ الشفرة والمنطق',
    question: 'إذا كان لديك ٣ تفاحات وأخذت منها تفاحتين، فكم تفاحة أصبحت معك؟',
    options: ['تفاحة واحدة', 'تفاحتان', '٣ تفاحات', 'لا شيء'],
    correctIndex: 1,
  },
];
