import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Volume2,
  VolumeX,
  Sun,
  Moon,
  Home,
  User,
  ArrowRight,
  HelpCircle,
  Menu,
  X,
  Sparkles,
  LogOut,
  Gamepad2,
  Layers,
  BookmarkCheck,
  Radio,
  Wand2,
  Ticket,
  BookOpen,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useApp } from '../context/AppContext';
import { ALL_CATALOGS } from '../data/catalogs';

interface NavbarProps {
  variant?: 'main' | 'game' | 'chat';
  onOpenChatGuide?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ variant = 'main', onOpenChatGuide }) => {
  const { user, soundEnabled, toggleSound, darkMode, toggleDarkMode, logoutUser, savedRounds } =
    useApp();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Sync body offset class when main sidebar rail is mounted
  useEffect(() => {
    if (variant !== 'main') return;
    document.body.classList.add('has-right-sidebar');
    return () => {
      document.body.classList.remove('has-right-sidebar');
    };
  }, [variant]);

  const isActive = (path: string) => {
    if (path === '/arena') {
      return (
        location.pathname === '/' ||
        location.pathname === '/arena' ||
        location.pathname.startsWith('/station')
      );
    }
    return location.pathname === path || (path !== '/' && location.pathname.startsWith(path));
  };

  if (variant === 'game') {
    return (
      <header className="sticky top-0 z-40 border-b-2 border-[#0E0B17] bg-[#1B162A] text-[#F1EDF9]">
        <div className="sadu-ribbon" />
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" aria-label="الرئيسية">
            <BrandLogo size="sm" tone="dark" />
          </Link>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <Link
              to="/"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[#4C3D70] bg-[#2A2240] px-3 py-1.5 text-xs font-extrabold text-[#F1EDF9] hover:border-[#8B5CF6] transition"
            >
              <Home className="h-3.5 w-3.5 text-[#C4B5FD]" />
              الرئيسية
            </Link>

            {user ? (
              <Link
                to="/topup"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#0E0B17] bg-[#10D9A3] px-3 py-1.5 text-xs font-black text-[#0A1F1C] hover:bg-[#34E5B5] transition"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{user.credits} جولة</span>
              </Link>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#4C3D70] bg-[#2A2240] px-3 py-1.5 text-xs font-extrabold text-[#F1EDF9] hover:border-[#8B5CF6] transition"
              >
                <User className="h-3.5 w-3.5" />
                الدخول
              </Link>
            )}

            <button
              type="button"
              onClick={toggleDarkMode}
              title={darkMode ? 'الوضع الخزامي الهادئ' : 'الوضع الليلي الداكن'}
              aria-label={darkMode ? 'الوضع الخزامي الهادئ' : 'الوضع الليلي الداكن'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#4C3D70] bg-[#2A2240] text-[#F1EDF9] hover:border-[#8B5CF6] transition"
            >
              {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-[#C4B5FD]" />}
            </button>

            <button
              type="button"
              onClick={toggleSound}
              title={soundEnabled ? 'كتم الصوت' : 'تشغيل الصوت'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#4C3D70] bg-[#2A2240] text-[#F1EDF9] hover:border-[#8B5CF6] transition"
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
            </button>

            <Link
              to="/arena"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#0E0B17] bg-[#8B5CF6] px-3.5 py-1.5 text-xs font-black text-white shadow-[2px_2px_0px_#0E0B17] hover:bg-[#7C3AED] transition"
            >
              <span>ساحة الألعاب</span>
              <ArrowRight className="h-3.5 w-3.5 rotate-180" />
            </Link>
          </div>
        </div>
      </header>
    );
  }

  if (variant === 'chat') {
    return (
      <header className="sticky top-0 z-40 border-b-2 border-[#0E0B17] bg-[#1B162A] text-[#F1EDF9]">
        <div className="sadu-ribbon" />
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link to="/">
              <BrandLogo size="sm" tone="dark" />
            </Link>
            <span className="h-5 w-px bg-white/20" />
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D6452D] border border-[#0E0B17] px-3 py-0.5 text-xs font-black text-white">
              <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
              ساحة البث المباشر
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={toggleDarkMode}
              title={darkMode ? 'الوضع الخزامي الهادئ' : 'الوضع الليلي الداكن'}
              aria-label={darkMode ? 'الوضع الخزامي الهادئ' : 'الوضع الليلي الداكن'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#4C3D70] bg-[#2A2240] text-[#F1EDF9] hover:border-[#8B5CF6] transition"
            >
              {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-[#C4B5FD]" />}
            </button>
            {onOpenChatGuide && (
              <button
                type="button"
                onClick={onOpenChatGuide}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#4C3D70] bg-[#2A2240] px-3.5 py-1.5 text-xs font-extrabold text-[#F1EDF9] hover:border-[#10D9A3] transition"
              >
                <HelpCircle className="h-3.5 w-3.5 text-[#10D9A3]" />
                دليل البث المباشر
              </button>
            )}
            <Link
              to="/arena"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#0E0B17] bg-[#8B5CF6] px-3.5 py-1.5 text-xs font-black text-white shadow-[2px_2px_0px_#0E0B17]"
            >
              <span>ساحة الألعاب</span>
              <ArrowRight className="h-3.5 w-3.5 rotate-180" />
            </Link>
          </div>
        </div>
      </header>
    );
  }

  const sidebarItems = [
    { to: '/arena', label: 'ساحة الألعاب', icon: Gamepad2, iconColor: 'text-[#C4B5FD]' },
    {
      to: '/catalogs',
      label: `الكتالوجات (${ALL_CATALOGS.length})`,
      icon: Layers,
      iconColor: 'text-amber-300',
    },
    {
      to: '/mygames',
      label: 'جولاتي المحفوظة',
      icon: BookmarkCheck,
      iconColor: 'text-rose-300',
      badge: savedRounds.length > 0 ? savedRounds.length : undefined,
    },
    { to: '/chat-play', label: 'ساحة البث المباشر', icon: Radio, iconColor: 'text-[#6EE7B7]' },
    { to: '/studio', label: 'مصنع الأسئلة', icon: Wand2, iconColor: 'text-sky-300' },
    { to: '/topup', label: 'الباقات والرصيد', icon: Ticket, iconColor: 'text-pink-300' },
    { to: '/how-to-play', label: 'دليل اللعب', icon: BookOpen, iconColor: 'text-slate-300' },
  ];

  return (
    <>
      {/* Fixed 5px Signature Sadu Ribbon across very top */}
      <div className="fixed top-0 inset-x-0 z-50 sadu-ribbon" />

      {/* ================= DESKTOP FIXED RIGHT SIDEBAR RAIL (Design 4 Signature) ================= */}
      <aside className="hidden lg:flex fixed top-[5px] right-0 bottom-0 w-[256px] z-40 flex-col justify-between bg-[#1B162A] border-l-2 border-[#0E0B17] px-4 py-6 text-[#F1EDF9] overflow-y-auto">
        <div>
          <Link to="/" aria-label="من أول — الرئيسية" className="block px-1">
            <BrandLogo size="md" tone="dark" />
          </Link>

          <nav className="mt-7 flex flex-col gap-2" aria-label="القائمة الرئيسية">
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`interactive-pill flex items-center justify-between rounded-xl px-3.5 py-2.5 text-[13.5px] font-extrabold transition-all duration-200 ${
                    active
                      ? 'bg-[#8B5CF6] text-white border-2 border-[#0E0B17] shadow-[3px_3px_0px_#0E0B17] -translate-x-1'
                      : 'bg-white/[0.04] text-[#C4BBD6] border-2 border-transparent hover:bg-white/[0.1] hover:text-white hover:-translate-x-1'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className={`h-4 w-4 ${active ? 'text-white' : item.iconColor}`} />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span className="rounded-full bg-[#F25C43] px-2 py-0.5 text-[10px] font-black text-white">
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Bottom Credits, Account & Mode Controls Card */}
        <div className="mt-6 rounded-2xl border-2 border-[#4C3D70] bg-[#2A2240] p-3.5 shadow-[4px_4px_0px_#0E0B17]">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-black text-[#DDD6FE]">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              <span>{user ? 'رصيد الجولات' : 'ابدأ اللعب'}</span>
            </span>
            <span className="rounded-lg bg-[#10D9A3] px-2.5 py-0.5 text-[11px] font-black text-[#0A1F1C]">
              {user ? `${user.credits} جولة` : 'حساب مجاني'}
            </span>
          </div>

          {user && (
            <div className="mt-2 flex items-center justify-between text-[11px] font-bold text-[#C4BBD6]">
              <span className="truncate">{user.name}</span>
              <button
                type="button"
                onClick={logoutUser}
                title="تسجيل الخروج"
                className="inline-flex items-center gap-1 text-rose-300 hover:text-rose-200 transition"
              >
                <LogOut className="h-3 w-3" />
                <span>خروج</span>
              </button>
            </div>
          )}

          <div className="mt-3 flex items-center gap-2">
            <Link
              to={user ? '/topup' : '/login'}
              className="flex-1 rounded-xl border-[1.8px] border-[#0E0B17] bg-[#0D7C66] py-2 text-center text-xs font-black text-white shadow-[2px_2px_0px_#0E0B17] hover:bg-[#10B981] hover:text-[#06211B] transition"
            >
              {user ? 'شحن الرصيد' : 'تسجيل الدخول'}
            </Link>
            <button
              type="button"
              onClick={toggleDarkMode}
              title={darkMode ? 'الوضع الخزامي الهادئ' : 'الوضع الليلي الداكن'}
              aria-label={darkMode ? 'الوضع الخزامي الهادئ' : 'الوضع الليلي الداكن'}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-[1.8px] border-[#4C3D70] bg-[#1B162A] text-[#F1EDF9] hover:border-[#8B5CF6] transition"
            >
              {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-[#C4B5FD]" />}
            </button>
            <button
              type="button"
              onClick={toggleSound}
              title={soundEnabled ? 'كتم الصوت' : 'تشغيل الصوت'}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-[1.8px] border-[#4C3D70] bg-[#1B162A] text-[#F1EDF9] hover:border-[#8B5CF6] transition"
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
            </button>
          </div>
        </div>
      </aside>

      {/* ================= MOBILE / TABLET TOP BAR + SLIDE DRAWER (< 1024px) ================= */}
      <header className="lg:hidden sticky top-[5px] z-40 border-b-2 border-[#0E0B17] bg-[#1B162A] text-[#F1EDF9]">
        <div className="mx-auto flex h-16 items-center justify-between px-4">
          <Link to="/" aria-label="من أول — الرئيسية">
            <BrandLogo size="sm" tone="dark" />
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleDarkMode}
              title={darkMode ? 'الوضع الخزامي الهادئ' : 'الوضع الليلي الداكن'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#4C3D70] bg-[#2A2240] text-[#F1EDF9]"
            >
              {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-[#C4B5FD]" />}
            </button>
            <button
              type="button"
              onClick={toggleSound}
              title={soundEnabled ? 'كتم الصوت' : 'تشغيل الصوت'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#4C3D70] bg-[#2A2240] text-[#F1EDF9]"
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#0E0B17] bg-[#8B5CF6] text-white"
              aria-label="القائمة"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="border-t-2 border-[#0E0B17] bg-[#1B162A] px-4 py-4 space-y-2 animate-pop-in">
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center justify-between rounded-xl px-4 py-2.5 text-sm font-extrabold ${
                    active
                      ? 'bg-[#8B5CF6] text-white border-2 border-[#0E0B17]'
                      : 'bg-white/[0.05] text-[#EDE8F5] hover:bg-white/[0.1]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span className="rounded-full bg-[#F25C43] px-2 py-0.5 text-[10px] font-black text-white">
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}

            <div className="pt-3 border-t border-white/10">
              {user ? (
                <div className="flex items-center justify-between rounded-xl border border-[#4C3D70] bg-[#2A2240] px-4 py-3">
                  <div>
                    <div className="text-sm font-black text-white">{user.name}</div>
                    <div className="text-xs text-[#10D9A3] font-extrabold">الرصيد: {user.credits} جولة</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      logoutUser();
                      setMobileMenuOpen(false);
                    }}
                    className="rounded-lg border border-[#0E0B17] bg-[#D6452D] px-3 py-1.5 text-xs font-black text-white"
                  >
                    خروج
                  </button>
                </div>
              ) : (
                <Link
                  to="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block w-full rounded-xl border-2 border-[#0E0B17] bg-[#10D9A3] py-2.5 text-center text-sm font-black text-[#0A1F1C]"
                >
                  تسجيل الدخول
                </Link>
              )}
            </div>
          </div>
        )}
      </header>
    </>
  );
};
