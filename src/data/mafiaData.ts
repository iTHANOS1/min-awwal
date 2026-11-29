export interface MafiaCharacter {
  id: string;
  name: string;
  style:
    | 'elder-bisht'
    | 'woman-abaya'
    | 'sheikh-gold'
    | 'man-shemagh-smile'
    | 'lady-burgundy'
    | 'youth-cap'
    | 'youth-glasses'
    | 'man-shemagh-beard'
    | 'man-ghutra-white'
    | 'man-shemagh-glasses'
    | 'elder-shemagh'
    | 'boy-thobe'
    | 'man-shemagh-formal'
    | 'man-olive-jacket'
    | 'man-suit-shemagh'
    | 'youth-curly'
    | 'youth-shemagh-long'
    | 'man-shemagh-classic';
}

export const MAFIA_CHARACTERS: MafiaCharacter[] = [
  { id: 'c1', name: 'أبو سلطان', style: 'elder-bisht' },
  { id: 'c2', name: 'نورة', style: 'woman-abaya' },
  { id: 'c3', name: 'أبو فهد', style: 'sheikh-gold' },
  { id: 'c4', name: 'خالد', style: 'man-shemagh-smile' },
  { id: 'c5', name: 'سيدة', style: 'lady-burgundy' },
  { id: 'c6', name: 'فيصل', style: 'youth-cap' },
  { id: 'c7', name: 'طلال', style: 'youth-glasses' },
  { id: 'c8', name: 'تركي', style: 'man-shemagh-beard' },
  { id: 'c9', name: 'سعود', style: 'man-ghutra-white' },
  { id: 'c10', name: 'د. ناصر', style: 'man-shemagh-glasses' },
  { id: 'c11', name: 'أبو راشد', style: 'elder-shemagh' },
  { id: 'c12', name: 'عمر', style: 'boy-thobe' },
  { id: 'c13', name: 'بندر', style: 'man-shemagh-formal' },
  { id: 'c14', name: 'ماجد', style: 'man-olive-jacket' },
  { id: 'c15', name: 'الأستاذ نايف', style: 'man-suit-shemagh' },
  { id: 'c16', name: 'يزيد', style: 'youth-curly' },
  { id: 'c17', name: 'راكان', style: 'youth-shemagh-long' },
  { id: 'c18', name: 'عبدالله', style: 'man-shemagh-classic' },
];

export type MafiaRole =
  | 'mafia'
  | 'silencer'
  | 'doctor'
  | 'detective'
  | 'hunter'
  | 'mayor'
  | 'jester'
  | 'citizen';

export const MAFIA_ROLE_INFO: Record<
  MafiaRole,
  {
    label: string;
    emoji: string;
    color: string;
    bg: string;
    border: string;
    description: string;
    team: 'mafia' | 'citizens' | 'solo';
  }
> = {
  mafia: {
    label: 'مافيا',
    emoji: '🕶️',
    color: '#B91C1C',
    bg: '#FEF2F2',
    border: '#DC2626',
    description:
      'أنت من عصابة المافيا! تختار بالسر هدفاً لإخراجه كل ليلة، وتُقنع الطاولة في النهار أنك بريء حتى تتساوى أعدادكم مع المواطنين.',
    team: 'mafia',
  },
  silencer: {
    label: 'المُسْكِت (حليف المافيا)',
    emoji: '🤐',
    color: '#9F1239',
    bg: '#FFF1F2',
    border: '#E11D48',
    description:
      'من صف عصابة المافيا! في كل ليلة تختار لاعباً واحداً يُمنع من النطق بحرف واحد خلال نقاش الصباح التالي — لا يدافع عن نفسه إلا بالإشارات!',
    team: 'mafia',
  },
  doctor: {
    label: 'الطبيب',
    emoji: '🛡️',
    color: '#0D7C66',
    bg: '#ECFDF5',
    border: '#0D7C66',
    description:
      'في كل ليلة تختار لاعباً لحمايته من هجوم المافيا (تستطيع حماية نفسك، ولا يمكن حماية نفس الشخص ليلتين متتاليتين).',
    team: 'citizens',
  },
  detective: {
    label: 'المحقق',
    emoji: '🔎',
    color: '#B45309',
    bg: '#FFFBEB',
    border: '#D97706',
    description:
      'في كل ليلة تفحص لاعباً واحداً لتعرف سراً إن كان من صف المافيا أم بريئاً، ثم تستخدم ذكاءك لتوجيه النقاش نهاراً.',
    team: 'citizens',
  },
  hunter: {
    label: 'الصياد',
    emoji: '🎯',
    color: '#1E40AF',
    bg: '#EFF6FF',
    border: '#2563EB',
    description:
      'من صف المواطنين! إذا استهدفتك المافيا ليلاً أو أخرجك الجميع بالتصويت نهاراً، تملك «طلقة أخيرة» تُخرج بها أي لاعب تشك فيه فوراً!',
    team: 'citizens',
  },
  mayor: {
    label: 'العمدة',
    emoji: '👑',
    color: '#047857',
    bg: '#ECFDF5',
    border: '#10B981',
    description:
      'من صف المواطنين! يمكنك في أي نهار كشف هويتك كعمدة للطاولة ليُحسب صوتك بصوتين (×٢) في التصويت الحاسم ضد المشتبه به!',
    team: 'citizens',
  },
  jester: {
    label: 'المخادع (الجوكر)',
    emoji: '🃏',
    color: '#7E22CE',
    bg: '#FAF5FF',
    border: '#9333EA',
    description:
      'دور مستقل خطير! هدفك الوحيد أن تجعل الطاولة تشك فيك وتُخرجك بالتصويت نهاراً — إذا أخرجوك تفوز أنت وحدك فوراً!',
    team: 'solo',
  },
  citizen: {
    label: 'مواطن',
    emoji: '👤',
    color: '#334155',
    bg: '#F8FAFC',
    border: '#64748B',
    description:
      'راقب تناقضات الكلام وردود الأفعال في النقاش النهاري، وتعاون مع الطبيب والمحقق والعمدة لإخراج جميع عناصر المافيا.',
    team: 'citizens',
  },
};

export interface MafiaMorningTwist {
  id: string;
  emoji: string;
  title: string;
  desc: string;
  durationOverrideSec?: number;
}

export const MAFIA_MORNING_TWISTS: MafiaMorningTwist[] = [
  {
    id: 'fast-trial',
    emoji: '⚡',
    title: 'محاكمة مستعجلة!',
    desc: 'الوقت ضيق اليوم — مدة النقاش ٦٠ ثانية فقط قبل إغلاق التصويت!',
    durationOverrideSec: 60,
  },
  {
    id: 'one-line-accuse',
    emoji: '🎙️',
    title: 'جولة الاتهام السريع',
    desc: 'قبل فتح التصويت، كل لاعب يوجّه اتهامه لشخص واحد بجملة واحدة قصيرة فقط!',
  },
  {
    id: 'point-321',
    emoji: '👉',
    title: 'الإشارة الجماعية (٣، ٢، ١!)',
    desc: 'عند انتهاء العد التنازلي، يشير جميع اللاعبين بأصابعهم نحو المشتبه به في نفس اللحظة!',
  },
  {
    id: 'no-interrupt',
    emoji: '⚖️',
    title: 'كرسي الدفاع (١٥ ثانية)',
    desc: 'الأعلى أصواتاً يحصل على ١٥ ثانية للدفاع عن نفسه دون مقاطعة أحد قبل تثبيت الإخراج!',
  },
  {
    id: 'whisper-ban',
    emoji: '📢',
    title: 'الشفافية الكاملة',
    desc: 'ممنوع أي همس أو نظرات جانبية اليوم — كل كلمة وتبرير تُقال بصوت مسموع للجميع!',
  },
  {
    id: 'reverse-order',
    emoji: '🔄',
    title: 'الهادئون أولاً!',
    desc: 'يبدأ النقاش اليوم من أكثر لاعبين التزموا الصمت في الجولة الماضية — نسمع رأيهم أولاً!',
  },
];
