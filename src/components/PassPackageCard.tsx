import React from 'react';
import { ArrowLeft, Sparkles, Layers } from 'lucide-react';
import type { PassPackage } from '../data/siteContent';

interface PassPackageCardProps {
  pkg: PassPackage;
  onSelect: (pkg: PassPackage) => void;
}

export const PassPackageCard: React.FC<PassPackageCardProps> = ({ pkg, onSelect }) => {
  const perRound = (pkg.priceSar / pkg.credits).toFixed(2);

  return (
    <div
      onClick={() => onSelect(pkg)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(pkg);
        }
      }}
      className={`pass-card group cursor-pointer flex flex-col justify-between ${
        pkg.highlight ? 'pass-card-highlight' : ''
      }`}
    >
      {/* Calm Rich Editorial Top Strip */}
      <div
        className="flex items-center justify-between gap-2 border-b border-[#151B26] px-5 py-3"
        style={{ backgroundColor: pkg.accentTo }}
      >
        <span className="inline-flex items-center gap-1.5 text-xs font-black text-white">
          <Layers className="h-3.5 w-3.5" />
          {pkg.tierName}
        </span>
        {pkg.badge ? (
          <span className="inline-flex items-center gap-1 rounded-lg bg-[#151B26] px-2.5 py-0.5 text-[10px] font-black text-[#7CE3C6]">
            <Sparkles className="h-3 w-3" />
            {pkg.badge}
          </span>
        ) : pkg.savingsText ? (
          <span className="rounded-lg bg-white/95 px-2 py-0.5 text-[10px] font-black text-[#151B26]">
            {pkg.savingsText}
          </span>
        ) : null}
      </div>

      {/* Main White Body */}
      <div className="p-5 flex-1 flex flex-col justify-between">
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="font-display text-2xl sm:text-3xl font-black text-[#151B26]">
              {pkg.titleAr}
            </div>
            <p className="mt-1 text-xs font-medium text-slate-600">{pkg.perks}</p>
          </div>

          <div className="text-left shrink-0">
            <div className="flex items-baseline gap-1 justify-end">
              <span className="font-display text-3xl sm:text-4xl font-black text-[#151B26]">
                {pkg.priceAr}
              </span>
              <span className="text-xs font-black text-slate-600">ريال</span>
            </div>
            <div className="text-[10px] font-bold text-slate-500">{perRound} ريال / جولة</div>
          </div>
        </div>

        {/* Bottom Action Strip */}
        <div className="mt-5 pt-4 border-t border-dashed border-[#151B26]/20 flex items-center justify-between">
          <span className="text-xs font-black text-[#151B26] group-hover:text-[#0D7C66] transition">
            اختر الباقة للدفع الآمن
          </span>
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#151B26] bg-[#0D7C66] text-white transition-transform group-hover:-translate-x-1">
            <ArrowLeft className="h-4 w-4" />
          </span>
        </div>
      </div>
    </div>
  );
};
