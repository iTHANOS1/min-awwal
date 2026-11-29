import React from 'react';
import type { MafiaCharacter } from '../data/mafiaData';

interface GulfAvatarProps {
  character: MafiaCharacter;
  size?: number;
  className?: string;
}

/**
 * 18 distinct Saudi/Gulf illustrated character avatars for Mafia rooms & player badges
 */
export const GulfAvatar: React.FC<GulfAvatarProps> = ({
  character,
  size = 56,
  className = '',
}) => {
  const s = character.style;
  const isWoman = s === 'woman-abaya' || s === 'lady-burgundy';
  const hasShemagh =
    s === 'man-shemagh-smile' ||
    s === 'man-shemagh-beard' ||
    s === 'man-shemagh-glasses' ||
    s === 'elder-shemagh' ||
    s === 'man-shemagh-formal' ||
    s === 'man-suit-shemagh' ||
    s === 'youth-shemagh-long' ||
    s === 'man-shemagh-classic';
  const hasWhiteGhutra = s === 'elder-bisht' || s === 'sheikh-gold' || s === 'man-ghutra-white';
  const hasBisht = s === 'elder-bisht' || s === 'sheikh-gold';
  const hasGlasses = s === 'youth-glasses' || s === 'man-shemagh-glasses';
  const hasElderBeard = s === 'elder-bisht' || s === 'sheikh-gold' || s === 'elder-shemagh';
  const hasDarkBeard =
    s === 'man-shemagh-smile' ||
    s === 'man-shemagh-beard' ||
    s === 'man-shemagh-glasses' ||
    s === 'man-olive-jacket' ||
    s === 'man-shemagh-classic';

  const bgPalette: Record<MafiaCharacter['style'], string> = {
    'elder-bisht': '#26293B',
    'woman-abaya': '#1F2233',
    'sheikh-gold': '#2A2738',
    'man-shemagh-smile': '#27243A',
    'lady-burgundy': '#2E1F33',
    'youth-cap': '#1E2C2E',
    'youth-glasses': '#21253A',
    'man-shemagh-beard': '#2D2131',
    'man-ghutra-white': '#22283A',
    'man-shemagh-glasses': '#2E232C',
    'elder-shemagh': '#2B242B',
    'boy-thobe': '#1F2836',
    'man-shemagh-formal': '#2C2232',
    'man-olive-jacket': '#252B27',
    'man-suit-shemagh': '#2C2526',
    'youth-curly': '#252736',
    'youth-shemagh-long': '#282338',
    'man-shemagh-classic': '#2A2233',
  };

  const skinTone =
    s === 'man-olive-jacket' || s === 'elder-shemagh'
      ? '#C68B59'
      : s === 'lady-burgundy' || s === 'woman-abaya'
      ? '#EAC09E'
      : '#DDA97E';

  const shirtColor =
    s === 'lady-burgundy'
      ? '#7F1D3A'
      : s === 'woman-abaya'
      ? '#161822'
      : s === 'man-olive-jacket'
      ? '#4B5542'
      : s === 'man-suit-shemagh'
      ? '#6B4C35'
      : s === 'youth-cap'
      ? '#3F5E4D'
      : s === 'youth-curly'
      ? '#475569'
      : s === 'youth-glasses'
      ? '#27293D'
      : '#F8FAFC';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-label={character.name}
    >
      <rect width="64" height="64" rx="14" fill={bgPalette[s]} />

      {/* Shoulders / Outfit */}
      <path d="M12 64C12 50 20 45 32 45C44 45 52 50 52 64H12Z" fill={shirtColor} />

      {/* Bisht gold trim */}
      {hasBisht && (
        <>
          <path d="M12 64C12 51 19 46 26 45V64H12Z" fill={s === 'elder-bisht' ? '#785A3C' : '#1E293B'} />
          <path d="M52 64C52 51 45 46 38 45V64H52Z" fill={s === 'elder-bisht' ? '#785A3C' : '#1E293B'} />
          <line x1="25" y1="45" x2="25" y2="64" stroke="#FACC15" strokeWidth="2.4" />
          <line x1="39" y1="45" x2="39" y2="64" stroke="#FACC15" strokeWidth="2.4" />
        </>
      )}

      {/* Shemagh / Ghutra flowing drape */}
      {(hasShemagh || hasWhiteGhutra) && (
        <>
          <path
            d="M16 56L20 22C21 15 26 12 32 12C38 12 43 15 44 22L48 56H39L39 46H25L25 56H16Z"
            fill={hasShemagh ? '#FEE2E2' : '#F8FAFC'}
          />
          {hasShemagh && (
            <path
              d="M19 48H25M39 48H45M20 38H24M40 38H44M22 18H42"
              stroke="#DC2626"
              strokeWidth="2.4"
              strokeDasharray="3 2"
            />
          )}
        </>
      )}

      {/* Hijab / Abaya */}
      {isWoman && (
        <path
          d="M17 58L20 24C21 16 26 12 32 12C38 12 43 16 44 24L47 58H17Z"
          fill="#151722"
          stroke="#2E3247"
          strokeWidth="1.2"
        />
      )}

      {/* Neck */}
      <rect x="28" y="38" width="8" height="9" rx="3" fill={skinTone} />

      {/* Face */}
      <ellipse cx="32" cy="30" rx="10.5" ry="12" fill={skinTone} />

      {/* Hair for non-headwear youth */}
      {!hasShemagh && !hasWhiteGhutra && !isWoman && (
        <>
          {s === 'youth-cap' ? (
            <>
              <path d="M21 25C21 16 43 16 43 25H21Z" fill="#1E293B" />
              <rect x="21" y="22" width="22" height="4" rx="2" fill="#FFD60A" />
            </>
          ) : (
            <path
              d="M21 28C20 17 26 14 32 14C38 14 44 17 43 28C41 22 38 20 32 20C26 20 23 22 21 28Z"
              fill={s === 'youth-curly' ? '#3F2A1D' : '#18181B'}
            />
          )}
        </>
      )}

      {/* Aqal (black cord on top of Shemagh/Ghutra) */}
      {(hasShemagh || hasWhiteGhutra) && (
        <>
          <rect x="21" y="15" width="22" height="4.2" rx="2.1" fill="#0F1016" />
          <rect x="22" y="19" width="20" height="2.4" rx="1.2" fill="#1C1E2B" />
        </>
      )}

      {/* Eyes */}
      <circle cx="28" cy="29.5" r="1.4" fill="#111116" />
      <circle cx="36" cy="29.5" r="1.4" fill="#111116" />

      {/* Glasses */}
      {hasGlasses && (
        <g stroke="#0F172A" strokeWidth="1.4" fill="rgba(255,255,255,0.18)">
          <rect x="24" y="26.5" width="7" height="5.5" rx="2" />
          <rect x="33" y="26.5" width="7" height="5.5" rx="2" />
          <line x1="31" y1="29" x2="33" y2="29" />
        </g>
      )}

      {/* Beard / Smile */}
      {hasElderBeard && (
        <path d="M23 33C23 41 27 44 32 44C37 44 41 41 41 33C38 36 26 36 23 33Z" fill="#E2E8F0" />
      )}
      {hasDarkBeard && (
        <path d="M23.5 34C24 40 27.5 42.5 32 42.5C36.5 42.5 40 40 40.5 34C37.5 36.5 26.5 36.5 23.5 34Z" fill="#1E1B18" />
      )}
      <path d="M29 36.5C30.5 38 33.5 38 35 36.5" stroke={hasDarkBeard ? '#F8FAFC' : '#7C3F2C'} strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
};
