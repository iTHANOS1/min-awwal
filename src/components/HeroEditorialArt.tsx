import React from 'react';

/**
 * 100% Original Editorial Ink-Engraved Pop-Poster Hero Artwork for «من أول»
 * Harmonized with the calm Mint-Jade (#C4EFE0) hero canvas using deep slate ink (#151B26),
 * forest emerald (#0D7C66), warm ivory (#FFFDF8), and muted terracotta (#D6452D) — zero glare.
 */
export const HeroEditorialArt: React.FC = () => {
  return (
    <div className="relative w-full select-none flex items-center justify-center">
      <svg
        viewBox="0 0 540 370"
        className="w-full max-w-[500px] h-auto overflow-visible"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="رسم تحريري أصلي لكأس التحدّي وبطاقات ألعاب من أول"
      >
        <defs>
          <pattern id="inkHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
            <line x1="0" y1="0" x2="0" y2="8" stroke="#151B26" strokeWidth="1.4" />
          </pattern>
          <pattern id="tealHatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)">
            <line x1="0" y1="0" x2="0" y2="7" stroke="#0D7C66" strokeWidth="1.3" />
          </pattern>
          <pattern id="halftoneDots" width="12" height="12" patternUnits="userSpaceOnUse">
            <circle cx="3" cy="3" r="1.9" fill="#0D7C66" opacity="0.22" />
          </pattern>
        </defs>

        {/* Soft Editorial Backdrop Circle */}
        <circle cx="275" cy="195" r="146" fill="url(#halftoneDots)" />
        <circle cx="275" cy="195" r="116" fill="#FFFDF8" stroke="#151B26" strokeWidth="3.5" />
        <circle cx="275" cy="195" r="103" stroke="#0D7C66" strokeWidth="1.8" strokeDasharray="7 6" opacity="0.5" />

        {/* Subtle Graphic Motion Rays */}
        {[
          [94, 68, 136, 100],
          [456, 65, 414, 98],
          [52, 186, 102, 188],
          [492, 194, 444, 192],
          [86, 294, 128, 266],
          [458, 298, 416, 268],
        ].map(([x1, y1, x2, y2], idx) => (
          <line
            key={idx}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="#151B26"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        ))}

        {/* === CARD 1 (Left Tilted): 600-Point Trivia Card === */}
        <g transform="translate(54 110) rotate(-13)">
          <rect x="6" y="6" width="122" height="158" rx="15" fill="#151B26" />
          <rect x="0" y="0" width="122" height="158" rx="15" fill="#FFFDF8" stroke="#151B26" strokeWidth="3.5" />
          <path d="M2 15C2 7.8 7.8 2 15 2H107C114.2 2 120 7.8 120 15V42H2V15Z" fill="#D6452D" stroke="#151B26" strokeWidth="3" />
          <rect x="10" y="52" width="102" height="12" rx="4" fill="url(#inkHatch)" opacity="0.24" />
          <text
            x="61"
            y="109"
            textAnchor="middle"
            fill="#151B26"
            fontFamily="Changa, Alexandria, sans-serif"
            fontWeight="900"
            fontSize="42"
          >
            600
          </text>
          <rect x="24" y="123" width="74" height="22" rx="11" fill="#0D7C66" stroke="#151B26" strokeWidth="2.4" />
          <text
            x="61"
            y="138"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Alexandria, sans-serif"
            fontWeight="900"
            fontSize="10.5"
          >
            سؤال وجواب
          </text>
        </g>

        {/* === CARD 2 (Right Tilted): Hex Letters Tile «أ» === */}
        <g transform="translate(362 86) rotate(12)">
          <polygon points="70,10 128,43 128,109 70,142 12,109 12,43" fill="#151B26" />
          <polygon
            points="64,4 122,37 122,103 64,136 6,103 6,37"
            fill="#0D7C66"
            stroke="#151B26"
            strokeWidth="3.8"
            strokeLinejoin="round"
          />
          <polygon
            points="64,18 108,43 108,97 64,122 20,97 20,43"
            fill="#FFFDF8"
            stroke="#151B26"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <polygon
            points="64,18 108,43 108,97 64,122 20,97 20,43"
            fill="url(#tealHatch)"
            opacity="0.14"
          />
          <text
            x="64"
            y="90"
            textAnchor="middle"
            fill="#151B26"
            fontFamily="Changa, Alexandria, sans-serif"
            fontWeight="900"
            fontSize="52"
          >
            أ
          </text>
        </g>

        {/* === CARD 3 (Bottom-Right Tilted): Mafia Secret Card === */}
        <g transform="translate(345 224) rotate(-8)">
          <rect x="6" y="6" width="126" height="82" rx="14" fill="#151B26" />
          <rect x="0" y="0" width="126" height="82" rx="14" fill="#1E2534" stroke="#151B26" strokeWidth="3.2" />
          <rect x="6" y="6" width="114" height="70" rx="10" fill="#263042" stroke="#D99B26" strokeWidth="2" />
          <path d="M32 37H94L84 20H42L32 37Z" fill="#FFFDF8" stroke="#151B26" strokeWidth="2.4" />
          <rect x="24" y="35" width="78" height="7" rx="3.5" fill="#D6452D" />
          <circle cx="49" cy="53" r="6.5" fill="#7CE3C6" />
          <circle cx="77" cy="53" r="6.5" fill="#7CE3C6" />
          <line x1="55.5" y1="53" x2="70.5" y2="53" stroke="#FFFDF8" strokeWidth="2.2" />
        </g>

        {/* === CENTERPIECE: Crowned «من أول» Championship Trophy === */}
        <g className="animate-float-slow">
          <path
            d="M214 118H344L332 216C328 246 306 266 279 266C252 266 230 246 226 216L214 118Z"
            fill="#151B26"
            transform="translate(7 7)"
          />
          <path
            d="M216 134C180 134 176 184 206 200L224 204"
            stroke="#151B26"
            strokeWidth="11"
            strokeLinecap="round"
          />
          <path
            d="M216 134C180 134 176 184 206 200L224 204"
            stroke="#D99B26"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <path
            d="M336 134C372 134 376 184 346 200L328 204"
            stroke="#151B26"
            strokeWidth="11"
            strokeLinecap="round"
          />
          <path
            d="M336 134C372 134 376 184 346 200L328 204"
            stroke="#D99B26"
            strokeWidth="4.5"
            strokeLinecap="round"
          />

          <path
            d="M210 112H342L330 212C326 244 304 264 276 264C248 264 226 244 222 212L210 112Z"
            fill="#FFFDF8"
            stroke="#151B26"
            strokeWidth="4.2"
            strokeLinejoin="round"
          />
          <path
            d="M276 112H342L330 212C326 244 304 264 276 264V112Z"
            fill="url(#inkHatch)"
            opacity="0.22"
          />
          <rect x="203" y="102" width="146" height="19" rx="8" fill="#D6452D" stroke="#151B26" strokeWidth="3.8" />

          {/* Crown Above Cup */}
          <path
            d="M233 88L244 50L276 70L308 50L319 88H233Z"
            fill="#F4C95D"
            stroke="#151B26"
            strokeWidth="3.8"
            strokeLinejoin="round"
          />
          <circle cx="244" cy="45" r="5.5" fill="#D6452D" stroke="#151B26" strokeWidth="2.6" />
          <circle cx="276" cy="39" r="6.8" fill="#0D7C66" stroke="#151B26" strokeWidth="2.6" />
          <circle cx="308" cy="45" r="5.5" fill="#D6452D" stroke="#151B26" strokeWidth="2.6" />

          {/* Lightning Crest Inside Cup */}
          <path
            d="M286 137L251 191H276L266 236L303 180H278L286 137Z"
            fill="#0D7C66"
            stroke="#151B26"
            strokeWidth="3.6"
            strokeLinejoin="round"
          />

          {/* Pedestal */}
          <rect x="260" y="264" width="32" height="30" fill="#FFFDF8" stroke="#151B26" strokeWidth="3.8" />
          <rect x="218" y="294" width="114" height="22" rx="7" fill="#151B26" />
          <rect x="212" y="288" width="118" height="22" rx="7" fill="#0D7C66" stroke="#151B26" strokeWidth="3.6" />
          <rect x="234" y="294" width="74" height="10" rx="4" fill="#FFFDF8" />
        </g>

        {/* Accents & Sticker */}
        <path
          d="M168 58L174 73L190 79L174 85L168 100L162 85L146 79L162 73L168 58Z"
          fill="#D6452D"
          stroke="#151B26"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <path
          d="M448 168L453 178L464 182L453 186L448 196L443 186L432 182L443 178L448 168Z"
          fill="#FFFDF8"
          stroke="#151B26"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
        <g transform="translate(152 294) rotate(-4)">
          <rect x="4" y="4" width="108" height="36" rx="11" fill="#151B26" />
          <rect x="0" y="0" width="108" height="36" rx="11" fill="#D6452D" stroke="#151B26" strokeWidth="3" />
          <text
            x="54"
            y="24"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Changa, Alexandria, sans-serif"
            fontWeight="900"
            fontSize="17"
          >
            #١ من أول!
          </text>
        </g>
      </svg>
    </div>
  );
};
