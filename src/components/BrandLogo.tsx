import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  tone?: 'light' | 'dark';
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  tone = 'light',
  className = '',
}) => {
  const dims = {
    sm: { icon: 34, title: 'text-lg', tag: 'text-[9px]' },
    md: { icon: 40, title: 'text-2xl', tag: 'text-[10px]' },
    lg: { icon: 50, title: 'text-3xl', tag: 'text-xs' },
  }[size];

  const isDarkBg = tone === 'dark';

  return (
    <span className={`inline-flex items-center gap-2.5 select-none group ${className}`} dir="rtl">
      <span
        className="relative inline-flex items-center justify-center rounded-xl bg-[#8B5CF6] border-2 border-[#0E0B17] shadow-[2.5px_2.5px_0px_#0E0B17] transition-transform duration-150 group-hover:-translate-y-0.5"
        style={{ width: dims.icon, height: dims.icon }}
      >
        <svg viewBox="0 0 40 40" className="h-full w-full p-1" fill="none" aria-hidden="true">
          <path d="M20 4L36 20L20 36L4 20L20 4Z" fill="#151B26" />
          <path d="M13 23.5L20 11L27 23.5H22.4L20 18.4L17.6 23.5H13Z" fill="#7CE3C6" />
          <circle cx="20" cy="28" r="2.8" fill="#FBBF24" />
        </svg>
      </span>

      <span className="flex flex-col leading-none">
        <span
          className={`font-display font-black tracking-tight ${dims.title} ${
            isDarkBg ? 'text-[#F4EFE6]' : 'text-[#1A1526] dark:text-[#F4EFE6]'
          }`}
        >
          من <span className={isDarkBg ? 'text-[#6EE7B7]' : 'text-[#5B21B6] dark:text-[#6EE7B7]'}>أول</span>
        </span>
        <span
          className={`mt-0.5 font-bold tracking-wider ${dims.tag} ${
            isDarkBg ? 'text-[#A99EC4]' : 'text-slate-600 dark:text-[#A99EC4]'
          }`}
        >
          ساحة التحدّي
        </span>
      </span>
    </span>
  );
};
