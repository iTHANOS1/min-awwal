import React from 'react';

/**
 * 100% Original Matching Pop-Editorial Ink-Print Artworks for the 3 Core Arena Modes of «من أول».
 * Designed in the exact visual language of the platform's editorial poster hero:
 * crisp ink outlines, calm eye-friendly pastel canvases, halftone print dots, and unmistakable game motifs.
 */

export const QABoardArt: React.FC = () => (
  <div className="relative h-48 w-full overflow-hidden border-b-2 border-[#1E1730] bg-[#C8BBE8] select-none">
    <svg
      viewBox="0 0 420 220"
      className="h-full w-full transition-transform duration-500 group-hover:scale-105"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="تحدّي اللوحة — سؤال وجواب في منصة من أول"
    >
      <defs>
        <pattern id="qaDots" width="14" height="14" patternUnits="userSpaceOnUse">
          <circle cx="3" cy="3" r="1.6" fill="#5B21B6" opacity="0.2" />
        </pattern>
      </defs>
      <rect width="420" height="220" fill="#C8BBE8" />
      <rect width="420" height="220" fill="url(#qaDots)" />

      {/* Decorative Sunburst Ring */}
      <circle cx="210" cy="116" r="88" fill="#EDE8F5" stroke="#1E1730" strokeWidth="2.8" />
      <circle cx="210" cy="116" r="78" stroke="#6D28D9" strokeWidth="1.5" strokeDasharray="6 5" opacity="0.45" />

      {/* Center Trivia Board Frame */}
      <g transform="translate(86 38)">
        <rect x="6" y="6" width="248" height="146" rx="16" fill="#151B26" />
        <rect x="0" y="0" width="248" height="146" rx="16" fill="#EDE8F5" stroke="#151B26" strokeWidth="3" />
        {/* Board Top Bar */}
        <path d="M2 16C2 8.3 8.3 2 16 2H232C239.7 2 246 8.3 246 16V34H2V16Z" fill="#0D7C66" stroke="#151B26" strokeWidth="2.5" />
        <circle cx="22" cy="18" r="4.5" fill="#C4EFE0" stroke="#151B26" strokeWidth="1.8" />
        <circle cx="38" cy="18" r="4.5" fill="#F4C95D" stroke="#151B26" strokeWidth="1.8" />
        <circle cx="54" cy="18" r="4.5" fill="#D6452D" stroke="#151B26" strokeWidth="1.8" />
        <text x="150" y="23" textAnchor="middle" fill="#FFFFFF" fontFamily="Changa, sans-serif" fontWeight="800" fontSize="13">
          لوحة التحدّي
        </text>

        {/* 3x2 Score Tiles (200 / 400 / 600) */}
        {[
          { x: 14, y: 44, label: '200', bg: '#E6F7F2', fg: '#0A6656' },
          { x: 92, y: 44, label: '400', bg: '#FEF3DC', fg: '#9A5609' },
          { x: 170, y: 44, label: '600', bg: '#D6452D', fg: '#FFFFFF' },
          { x: 14, y: 92, label: '200', bg: '#E6F7F2', fg: '#0A6656' },
          { x: 92, y: 92, label: '400', bg: '#FEF3DC', fg: '#9A5609' },
          { x: 170, y: 92, label: '600', bg: '#FDECE8', fg: '#B93822' },
        ].map((t, i) => (
          <g key={i} transform={`translate(${t.x} ${t.y})`}>
            <rect x="2.5" y="2.5" width="64" height="38" rx="9" fill="#151B26" />
            <rect x="0" y="0" width="64" height="38" rx="9" fill={t.bg} stroke="#151B26" strokeWidth="2.2" />
            <text x="32" y="25" textAnchor="middle" fill={t.fg} fontFamily="Changa, sans-serif" fontWeight="900" fontSize="18">
              {t.label}
            </text>
          </g>
        ))}
      </g>

      {/* Floating ×2 Power Card Stamp (Left) */}
      <g transform="translate(26 118) rotate(-12)">
        <rect x="4" y="4" width="60" height="44" rx="11" fill="#151B26" />
        <rect x="0" y="0" width="60" height="44" rx="11" fill="#F4C95D" stroke="#151B26" strokeWidth="2.6" />
        <text x="30" y="29" textAnchor="middle" fill="#151B26" fontFamily="Changa, sans-serif" fontWeight="900" fontSize="22">
          ×٢
        </text>
      </g>

      {/* Floating Question Badge (Right) */}
      <g transform="translate(342 54) rotate(11)">
        <rect x="4" y="4" width="52" height="52" rx="14" fill="#151B26" />
        <rect x="0" y="0" width="52" height="52" rx="14" fill="#D6452D" stroke="#151B26" strokeWidth="2.6" />
        <text x="26" y="36" textAnchor="middle" fill="#FFFFFF" fontFamily="Changa, sans-serif" fontWeight="900" fontSize="30">
          ؟
        </text>
      </g>
    </svg>

    <span className="absolute top-3 right-3 z-10 rounded-xl border-[1.6px] border-[#151B26] bg-[#5B21B6] px-3 py-1 text-[11px] font-black text-white shadow-[2px_2px_0px_#151B26]">
      ٧١ كتالوج · ١٬٢٧٨ سؤال
    </span>
  </div>
);

export const LettersHexArt: React.FC = () => (
  <div className="relative h-48 w-full overflow-hidden border-b-2 border-[#1E1730] bg-[#E6C7B5] select-none">
    <svg
      viewBox="0 0 420 220"
      className="h-full w-full transition-transform duration-500 group-hover:scale-105"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="سباق المسار — خلية الحروف في منصة من أول"
    >
      <defs>
        <pattern id="hexDots" width="14" height="14" patternUnits="userSpaceOnUse">
          <circle cx="3" cy="3" r="1.6" fill="#D6452D" opacity="0.18" />
        </pattern>
      </defs>
      <rect width="420" height="220" fill="#E6C7B5" />
      <rect width="420" height="220" fill="url(#hexDots)" />

      {/* Authentic Interlocking Colored Perimeter Hex Border Cells (No Flat Sticks!) */}
      {[
        // Top green hex border cells
        { x: 138, y: -6, fill: '#0D7C66' },
        { x: 190, y: -6, fill: '#0D7C66' },
        { x: 242, y: -6, fill: '#0D7C66' },
        // Bottom green hex border cells
        { x: 138, y: 178, fill: '#0D7C66' },
        { x: 190, y: 178, fill: '#0D7C66' },
        { x: 242, y: 178, fill: '#0D7C66' },
        // Left coral hex border cells
        { x: 60, y: 40, fill: '#D6452D' },
        { x: 86, y: 86, fill: '#D6452D' },
        { x: 60, y: 132, fill: '#D6452D' },
        // Right coral hex border cells
        { x: 320, y: 40, fill: '#D6452D' },
        { x: 346, y: 86, fill: '#D6452D' },
        { x: 320, y: 132, fill: '#D6452D' },
      ].map((b, idx) => (
        <g key={`b-${idx}`} transform={`translate(${b.x} ${b.y})`}>
          <polygon
            points="26,2 49,15 49,41 26,54 3,41 3,15"
            fill={b.fill}
            stroke="#151B26"
            strokeWidth="2.4"
            strokeLinejoin="round"
            opacity="0.92"
          />
        </g>
      ))}

      {/* Crisp Editorial Honeycomb Grid */}
      {[
        { x: 112, y: 40, ltr: 'ن', fill: '#FFFDF8', fg: '#151B26' },
        { x: 164, y: 40, ltr: 'أ', fill: '#0D7C66', fg: '#FFFFFF' },
        { x: 216, y: 40, ltr: 'س', fill: '#FFFDF8', fg: '#151B26' },
        { x: 268, y: 40, ltr: 'ق', fill: '#FFFDF8', fg: '#151B26' },

        { x: 138, y: 86, ltr: 'ح', fill: '#D6452D', fg: '#FFFFFF' },
        { x: 190, y: 86, ltr: 'م', fill: '#0D7C66', fg: '#FFFFFF' },
        { x: 242, y: 86, ltr: 'ر', fill: '#D6452D', fg: '#FFFFFF' },
        { x: 294, y: 86, ltr: 'ع', fill: '#D6452D', fg: '#FFFFFF' },

        { x: 112, y: 132, ltr: 'ف', fill: '#FFFDF8', fg: '#151B26' },
        { x: 164, y: 132, ltr: 'ب', fill: '#0D7C66', fg: '#FFFFFF' },
        { x: 216, y: 132, ltr: 'ك', fill: '#FFFDF8', fg: '#151B26' },
        { x: 268, y: 132, ltr: 'ل', fill: '#FFFDF8', fg: '#151B26' },
      ].map((h, i) => (
        <g key={i} transform={`translate(${h.x} ${h.y})`}>
          <polygon points="26,3 49,16 49,42 26,55 3,42 3,16" fill="#151B26" transform="translate(3 3)" />
          <polygon
            points="26,2 49,15 49,41 26,54 3,41 3,15"
            fill={h.fill}
            stroke="#151B26"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <text
            x="26"
            y="36"
            textAnchor="middle"
            fill={h.fg}
            fontFamily="Changa, sans-serif"
            fontWeight="900"
            fontSize="22"
          >
            {h.ltr}
          </text>
        </g>
      ))}
    </svg>

    <span className="absolute top-3 right-3 z-10 rounded-xl border border-[#151B26] bg-[#D6452D] px-3 py-1 text-[11px] font-black text-white shadow-[2px_2px_0px_#151B26]">
      شبكة ٥×٥ · ٢٨ حرف كامل
    </span>
  </div>
);

export const MafiaCardArt: React.FC = () => (
  <div className="relative h-48 w-full overflow-hidden border-b-2 border-[#1E1730] bg-[#1A2232] select-none">
    <svg
      viewBox="0 0 420 220"
      className="h-full w-full transition-transform duration-500 group-hover:scale-105"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="ليلة الشك — لعبة المافيا في منصة من أول"
    >
      <defs>
        <pattern id="mafiaDots" width="14" height="14" patternUnits="userSpaceOnUse">
          <circle cx="3" cy="3" r="1.4" fill="#C4EFE0" opacity="0.16" />
        </pattern>
      </defs>
      <rect width="420" height="220" fill="#1D2534" />
      <rect width="420" height="220" fill="url(#mafiaDots)" />

      {/* Warm Moon Disk */}
      <circle cx="92" cy="70" r="36" fill="#F4C95D" stroke="#151B26" strokeWidth="3" />
      <circle cx="106" cy="60" r="28" fill="#1D2534" />

      {/* Fanned Role Cards */}
      {/* Left Card: Doctor */}
      <g transform="translate(88 58) rotate(-14)">
        <rect x="4" y="4" width="84" height="118" rx="12" fill="#0F141D" />
        <rect x="0" y="0" width="84" height="118" rx="12" fill="#E6F7F2" stroke="#151B26" strokeWidth="2.8" />
        <rect x="0" y="0" width="84" height="28" rx="10" fill="#0D7C66" stroke="#151B26" strokeWidth="2.4" />
        <text x="42" y="19" textAnchor="middle" fill="#FFFFFF" fontFamily="Alexandria, sans-serif" fontWeight="900" fontSize="11">
          الطبيب
        </text>
        <path d="M42 46V84M23 65H61" stroke="#0D7C66" strokeWidth="10" strokeLinecap="round" />
      </g>

      {/* Right Card: Detective */}
      <g transform="translate(248 56) rotate(13)">
        <rect x="4" y="4" width="84" height="118" rx="12" fill="#0F141D" />
        <rect x="0" y="0" width="84" height="118" rx="12" fill="#FEF3DC" stroke="#151B26" strokeWidth="2.8" />
        <rect x="0" y="0" width="84" height="28" rx="10" fill="#B45309" stroke="#151B26" strokeWidth="2.4" />
        <text x="42" y="19" textAnchor="middle" fill="#FFFFFF" fontFamily="Alexandria, sans-serif" fontWeight="900" fontSize="11">
          المحقق
        </text>
        <circle cx="38" cy="66" r="16" fill="#FFFDF8" stroke="#151B26" strokeWidth="4" />
        <line x1="50" y1="78" x2="64" y2="94" stroke="#151B26" strokeWidth="5.5" strokeLinecap="round" />
      </g>

      {/* Center Hero Card: Mafia Silhouette */}
      <g transform="translate(158 34)">
        <rect x="6" y="6" width="104" height="148" rx="15" fill="#0B0F17" />
        <rect x="0" y="0" width="104" height="148" rx="15" fill="#FFFDF8" stroke="#151B26" strokeWidth="3.2" />
        <rect x="0" y="0" width="104" height="34" rx="12" fill="#D6452D" stroke="#151B26" strokeWidth="2.8" />
        <text x="52" y="23" textAnchor="middle" fill="#FFFFFF" fontFamily="Changa, sans-serif" fontWeight="900" fontSize="15">
          المافيا
        </text>
        {/* Classic Noir Hat & Glasses */}
        <path d="M24 76H80L70 50H34L24 76Z" fill="#151B26" />
        <rect x="14" y="74" width="76" height="8" rx="4" fill="#D6452D" stroke="#151B26" strokeWidth="2" />
        <rect x="26" y="92" width="22" height="14" rx="5" fill="#151B26" />
        <rect x="56" y="92" width="22" height="14" rx="5" fill="#151B26" />
        <line x1="48" y1="98" x2="56" y2="98" stroke="#151B26" strokeWidth="3" />
        <path d="M36 122H68" stroke="#151B26" strokeWidth="3.5" strokeLinecap="round" />
      </g>

      {/* Stars */}
      <circle cx="364" cy="48" r="3" fill="#F4C95D" />
      <circle cx="342" cy="36" r="2" fill="#C4EFE0" />
      <circle cx="54" cy="148" r="2.5" fill="#C4EFE0" />
    </svg>

    <span className="absolute top-3 right-3 z-10 rounded-xl border border-white/25 bg-[#151B26] px-3 py-1 text-[11px] font-black text-[#C4EFE0] shadow-[2px_2px_0px_#0D7C66]">
      ٤ – ١٦ لاعب · ٨ أدوار
    </span>
  </div>
);

export const BoxOfLiesArt: React.FC = () => (
  <div className="relative h-48 w-full overflow-hidden border-b-2 border-[#1E1730] bg-[#FEF3DC] select-none">
    <svg
      viewBox="0 0 420 220"
      className="h-full w-full transition-transform duration-500 group-hover:scale-105"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="صندوق الأكاذيب — تحدّي التضليل الذكي في منصة من أول"
    >
      <defs>
        <pattern id="liesDots" width="14" height="14" patternUnits="userSpaceOnUse">
          <circle cx="3" cy="3" r="1.5" fill="#B45309" opacity="0.18" />
        </pattern>
      </defs>
      <rect width="420" height="220" fill="#FEF3DC" />
      <rect width="420" height="220" fill="url(#liesDots)" />

      {/* Truth Card (Right) */}
      <g transform="translate(248 34) rotate(9)">
        <rect x="4" y="4" width="108" height="72" rx="12" fill="#151B26" />
        <rect x="0" y="0" width="108" height="72" rx="12" fill="#C4EFE0" stroke="#151B26" strokeWidth="2.8" />
        <text x="54" y="30" textAnchor="middle" fill="#064E3B" fontFamily="Changa, sans-serif" fontWeight="900" fontSize="16">
          الحقيقة ✓
        </text>
        <text x="54" y="54" textAnchor="middle" fill="#0D7C66" fontFamily="Alexandria, sans-serif" fontWeight="800" fontSize="13">
          +1000 نقطة
        </text>
      </g>

      {/* Bluff Lie Card (Left) */}
      <g transform="translate(56 42) rotate(-10)">
        <rect x="4" y="4" width="112" height="72" rx="12" fill="#151B26" />
        <rect x="0" y="0" width="112" height="72" rx="12" fill="#D6452D" stroke="#151B26" strokeWidth="2.8" />
        <text x="56" y="30" textAnchor="middle" fill="#FFFFFF" fontFamily="Changa, sans-serif" fontWeight="900" fontSize="16">
          كذبة مقنعة!
        </text>
        <text x="56" y="54" textAnchor="middle" fill="#FEF3DC" fontFamily="Alexandria, sans-serif" fontWeight="800" fontSize="12">
          +500 لكل منخدع
        </text>
      </g>

      {/* Center Mystery Crate Box */}
      <g transform="translate(148 92)">
        <rect x="6" y="6" width="124" height="96" rx="16" fill="#151B26" />
        <rect x="0" y="0" width="124" height="96" rx="16" fill="#5B21B6" stroke="#151B26" strokeWidth="3" />
        <rect x="0" y="0" width="124" height="24" rx="12" fill="#7C3AED" stroke="#151B26" strokeWidth="2.6" />
        <text x="62" y="70" textAnchor="middle" fill="#F4C95D" fontFamily="Changa, sans-serif" fontWeight="900" fontSize="42">
          ؟!
        </text>
      </g>
    </svg>

    <span className="absolute top-3 right-3 z-10 rounded-xl border border-[#151B26] bg-[#B45309] px-3 py-1 text-[11px] font-black text-white shadow-[2px_2px_0px_#151B26]">
      جديد مبتكر · بدون هوست منفصل 🔥
    </span>
  </div>
);

export const OutsiderArt: React.FC = () => (
  <div className="relative h-48 w-full overflow-hidden border-b-2 border-[#1E1730] bg-[#D1F2E6] select-none">
    <svg
      viewBox="0 0 420 220"
      className="h-full w-full transition-transform duration-500 group-hover:scale-105"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="من برا السالفة؟ — كشف المندس في المجلس"
    >
      <defs>
        <pattern id="outDots" width="14" height="14" patternUnits="userSpaceOnUse">
          <circle cx="3" cy="3" r="1.5" fill="#0D7C66" opacity="0.2" />
        </pattern>
      </defs>
      <rect width="420" height="220" fill="#D1F2E6" />
      <rect width="420" height="220" fill="url(#outDots)" />

      {/* 3 Knowing Cards */}
      {[
        { x: 46, y: 58, rot: -10, txt: 'الكبسة' },
        { x: 146, y: 46, rot: 0, txt: 'الكبسة' },
        { x: 246, y: 58, rot: 10, txt: 'الكبسة' },
      ].map((c, i) => (
        <g key={i} transform={`translate(${c.x} ${c.y}) rotate(${c.rot})`}>
          <rect x="4" y="4" width="76" height="106" rx="12" fill="#151B26" />
          <rect x="0" y="0" width="76" height="106" rx="12" fill="#FFFDF8" stroke="#151B26" strokeWidth="2.8" />
          <rect x="0" y="0" width="76" height="24" rx="10" fill="#0D7C66" stroke="#151B26" strokeWidth="2.4" />
          <text x="38" y="16" textAnchor="middle" fill="#FFFFFF" fontFamily="Alexandria, sans-serif" fontWeight="900" fontSize="10">
            داخل السالفة
          </text>
          <text x="38" y="66" textAnchor="middle" fill="#151B26" fontFamily="Changa, sans-serif" fontWeight="900" fontSize="16">
            {c.txt}
          </text>
        </g>
      ))}

      {/* Outsider Card Standing Out */}
      <g transform="translate(304 82) rotate(12)">
        <rect x="5" y="5" width="82" height="110" rx="13" fill="#151B26" />
        <rect x="0" y="0" width="82" height="110" rx="13" fill="#D6452D" stroke="#151B26" strokeWidth="3" />
        <text x="41" y="48" textAnchor="middle" fill="#FFFFFF" fontFamily="Changa, sans-serif" fontWeight="900" fontSize="34">
          ؟
        </text>
        <text x="41" y="84" textAnchor="middle" fill="#FEF3DC" fontFamily="Alexandria, sans-serif" fontWeight="900" fontSize="11">
          برا السالفة!
        </text>
      </g>
    </svg>

    <span className="absolute top-3 right-3 z-10 rounded-xl border border-[#151B26] bg-[#0D7C66] px-3 py-1 text-[11px] font-black text-white shadow-[2px_2px_0px_#151B26]">
      ١٠ تصنيفات · تشفير سري E2EE 🔐
    </span>
  </div>
);

export const BombRaceArt: React.FC = () => (
  <div className="relative h-48 w-full overflow-hidden border-b-2 border-[#1E1730] bg-[#1E1730] select-none">
    <svg
      viewBox="0 0 420 220"
      className="h-full w-full transition-transform duration-500 group-hover:scale-105"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="سباق القنبلة — سرعة الكلمات والبطاقات"
    >
      <defs>
        <pattern id="bombDots" width="14" height="14" patternUnits="userSpaceOnUse">
          <circle cx="3" cy="3" r="1.4" fill="#F4C95D" opacity="0.2" />
        </pattern>
      </defs>
      <rect width="420" height="220" fill="#1B162A" />
      <rect width="420" height="220" fill="url(#bombDots)" />

      {/* Center Bomb */}
      <circle cx="210" cy="126" r="56" fill="#0E0B17" stroke="#F4C95D" strokeWidth="3.2" />
      <circle cx="210" cy="126" r="46" fill="#D6452D" stroke="#0E0B17" strokeWidth="2.8" />
      <rect x="192" y="58" width="36" height="18" rx="6" fill="#F4C95D" stroke="#0E0B17" strokeWidth="2.6" />
      <path d="M210 58C210 42 232 38 242 26" stroke="#F4C95D" strokeWidth="4" strokeLinecap="round" />
      <circle cx="246" cy="24" r="8" fill="#10D9A3" stroke="#0E0B17" strokeWidth="2" />
      <text x="210" y="136" textAnchor="middle" fill="#FFFFFF" fontFamily="Changa, sans-serif" fontWeight="900" fontSize="26">
        بوم!
      </text>

      {/* Sabotage Chips */}
      <g transform="translate(36 86) rotate(-10)">
        <rect x="0" y="0" width="90" height="42" rx="10" fill="#10D9A3" stroke="#0E0B17" strokeWidth="2.6" />
        <text x="45" y="26" textAnchor="middle" fill="#0A1F1C" fontFamily="Alexandria, sans-serif" fontWeight="900" fontSize="13">
          عكس الدور 🔄
        </text>
      </g>
      <g transform="translate(292 88) rotate(11)">
        <rect x="0" y="0" width="92" height="42" rx="10" fill="#F4C95D" stroke="#0E0B17" strokeWidth="2.6" />
        <text x="46" y="26" textAnchor="middle" fill="#151B26" fontFamily="Alexandria, sans-serif" fontWeight="900" fontSize="13">
          حرف إجباري ⚡
        </text>
      </g>
    </svg>

    <span className="absolute top-3 right-3 z-10 rounded-xl border border-[#0E0B17] bg-[#D6452D] px-3 py-1 text-[11px] font-black text-white shadow-[2px_2px_0px_#F4C95D]">
      سرعة وحماس · مجاناً بالرابط ⚡
    </span>
  </div>
);

export const SpectrumScaleArt: React.FC = () => (
  <div className="relative h-48 w-full overflow-hidden border-b-2 border-[#1E1730] bg-[#DDD6FE] select-none">
    <svg
      viewBox="0 0 420 220"
      className="h-full w-full transition-transform duration-500 group-hover:scale-105"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="مقياس الطيف — قراءة الأفكار في منصة من أول"
    >
      <rect width="420" height="220" fill="#DDD6FE" />
      <path d="M55 170 A155 155 0 0 1 365 170" stroke="#151B26" strokeWidth="26" strokeLinecap="round" opacity="0.16" />
      <path d="M68 168 A142 142 0 0 1 165 62" stroke="#0D7C66" strokeWidth="20" strokeLinecap="round" />
      <path d="M165 62 A142 142 0 0 1 255 62" stroke="#F4C95D" strokeWidth="20" />
      <path d="M255 62 A142 142 0 0 1 352 168" stroke="#D6452D" strokeWidth="20" strokeLinecap="round" />
      <circle cx="210" cy="170" r="14" fill="#151B26" />
      <line x1="210" y1="170" x2="262" y2="74" stroke="#151B26" strokeWidth="7" strokeLinecap="round" />
      <circle cx="262" cy="74" r="9" fill="#F4C95D" stroke="#151B26" strokeWidth="3" />
      <rect x="28" y="176" width="90" height="30" rx="9" fill="#0D7C66" stroke="#151B26" strokeWidth="2.4" />
      <text x="73" y="196" textAnchor="middle" fill="#FFFFFF" fontFamily="Alexandria, sans-serif" fontWeight="900" fontSize="11">بارد ❄️ 0%</text>
      <rect x="302" y="176" width="90" height="30" rx="9" fill="#D6452D" stroke="#151B26" strokeWidth="2.4" />
      <text x="347" y="196" textAnchor="middle" fill="#FFFFFF" fontFamily="Alexandria, sans-serif" fontWeight="900" fontSize="11">نار 🔥 100%</text>
    </svg>
    <span className="absolute top-3 right-3 z-10 rounded-xl border border-[#151B26] bg-[#5B21B6] px-3 py-1 text-[11px] font-black text-white shadow-[2px_2px_0px_#151B26]">
      قراءة أفكار · ٢–١٢ لاعباً 🎯
    </span>
  </div>
);

export const WhoAmIArt: React.FC = () => (
  <div className="relative h-48 w-full overflow-hidden border-b-2 border-[#1E1730] bg-[#C4EFE0] select-none">
    <svg
      viewBox="0 0 420 220"
      className="h-full w-full transition-transform duration-500 group-hover:scale-105"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="مين أنا؟ — كشف الهوية السرية في منصة من أول"
    >
      <rect width="420" height="220" fill="#C4EFE0" />
      <g transform="translate(52 46) rotate(-8)">
        <rect x="4" y="4" width="98" height="122" rx="14" fill="#151B26" />
        <rect x="0" y="0" width="98" height="122" rx="14" fill="#FFFFFF" stroke="#151B26" strokeWidth="2.8" />
        <text x="49" y="54" textAnchor="middle" fill="#0D7C66" fontFamily="Changa, sans-serif" fontWeight="900" fontSize="14">بطاقة فهد</text>
        <text x="49" y="84" textAnchor="middle" fill="#151B26" fontFamily="Changa, sans-serif" fontWeight="900" fontSize="17">كابتن ماجد</text>
      </g>
      <g transform="translate(160 32)">
        <rect x="5" y="5" width="108" height="136" rx="16" fill="#151B26" />
        <rect x="0" y="0" width="108" height="136" rx="16" fill="#1B162A" stroke="#151B26" strokeWidth="3" />
        <text x="54" y="64" textAnchor="middle" fill="#F4C95D" fontFamily="Changa, sans-serif" fontWeight="900" fontSize="42">؟</text>
        <text x="54" y="104" textAnchor="middle" fill="#C4EFE0" fontFamily="Alexandria, sans-serif" fontWeight="900" fontSize="13">بطاقتك أنت!</text>
      </g>
      <g transform="translate(278 52) rotate(9)">
        <rect x="4" y="4" width="92" height="114" rx="14" fill="#151B26" />
        <rect x="0" y="0" width="92" height="114" rx="14" fill="#FEF3DC" stroke="#151B26" strokeWidth="2.8" />
        <text x="46" y="52" textAnchor="middle" fill="#B45309" fontFamily="Changa, sans-serif" fontWeight="900" fontSize="13">نعم / لا</text>
        <text x="46" y="82" textAnchor="middle" fill="#151B26" fontFamily="Changa, sans-serif" fontWeight="900" fontSize="16">المندي</text>
      </g>
    </svg>
    <span className="absolute top-3 right-3 z-10 rounded-xl border border-[#151B26] bg-[#0D7C66] px-3 py-1 text-[11px] font-black text-white shadow-[2px_2px_0px_#151B26]">
      الكل يرى بطاقتك إلا أنت 🪪
    </span>
  </div>
);

export const CodeRadarArt: React.FC = () => (
  <div className="relative h-48 w-full overflow-hidden border-b-2 border-[#1E1730] bg-[#161B26] select-none">
    <svg
      viewBox="0 0 420 220"
      className="h-full w-full transition-transform duration-500 group-hover:scale-105"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="رادار الشفرة — شبكة الكلمات السرية"
    >
      <rect width="420" height="220" fill="#161B26" />
      {[
        { x: 54, y: 40, w: 146, bg: '#0D7C66', fg: '#FFFFFF', t: 'فنجال' },
        { x: 214, y: 40, w: 146, bg: '#D6452D', fg: '#FFFFFF', t: 'قناع' },
        { x: 54, y: 94, w: 146, bg: '#EDE8F5', fg: '#151B26', t: 'مسبار' },
        { x: 214, y: 94, w: 146, bg: '#0D7C66', fg: '#FFFFFF', t: 'خيمة' },
        { x: 54, y: 148, w: 146, bg: '#1B162A', fg: '#F4C95D', t: '💥 قنبلة' },
        { x: 214, y: 148, w: 146, bg: '#D6452D', fg: '#FFFFFF', t: 'صاروخ' },
      ].map((c, i) => (
        <g key={i} transform={`translate(${c.x} ${c.y})`}>
          <rect x="0" y="0" width={c.w} height="42" rx="10" fill={c.bg} stroke="#F4C95D" strokeWidth={c.bg === '#1B162A' ? 2.4 : 1.6} />
          <text x={c.w / 2} y="27" textAnchor="middle" fill={c.fg} fontFamily="Changa, sans-serif" fontWeight="900" fontSize="16">
            {c.t}
          </text>
        </g>
      ))}
    </svg>
    <span className="absolute top-3 right-3 z-10 rounded-xl border border-[#F4C95D] bg-[#1B162A] px-3 py-1 text-[11px] font-black text-[#F4C95D] shadow-[2px_2px_0px_#D6452D]">
      تعاوني + فريقين · ١٦ كلمة 🛰️
    </span>
  </div>
);
