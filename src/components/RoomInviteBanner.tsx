import React, { useState } from 'react';
import { Check, Copy, Link2, Share2, Users, Wifi, RefreshCw } from 'lucide-react';
import type { ConnectionStatus } from '../utils/multiplayer';

interface RoomInviteBannerProps {
  roomCode: string;
  inviteUrl: string;
  gameTitle: string;
  status: ConnectionStatus;
  role: 'host' | 'guest';
  onlineCount: number;
  compact?: boolean;
  onSyncRequest?: () => void;
  onCopySuccess?: (msg: string) => void;
}

export const RoomInviteBanner: React.FC<RoomInviteBannerProps> = ({
  roomCode,
  inviteUrl,
  gameTitle,
  status,
  role,
  onlineCount,
  compact = false,
  onSyncRequest,
  onCopySuccess,
}) => {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const copyCode = () => {
    navigator.clipboard?.writeText(roomCode);
    setCopiedCode(true);
    onCopySuccess?.(`تم نسخ رمز الغرفة: ${roomCode}`);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const copyLink = () => {
    navigator.clipboard?.writeText(inviteUrl);
    setCopiedUrl(true);
    onCopySuccess?.('تم نسخ رابط الدعوة المباشر! شاركه مع أصدقائك لينضموا فوراً.');
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const shareWhatsApp = () => {
    const msg = `حياكم معنا في «${gameTitle}» أونلاين على منصة من أول! 🎮\nرمز الغرفة: ${roomCode}\nاضغط للانضمام مباشرة من جوالك:\n${inviteUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  const statusBadge =
    status === 'connected' ? (
      <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#0D7C66]/40 bg-[#E6F7F2] px-2.5 py-1 text-[11px] font-black text-[#0A6656]">
        <span className="h-2 w-2 rounded-full bg-[#10D9A3] animate-pulse" />
        <span>متصل أونلاين {role === 'host' ? '(المضيف)' : '(ضيف متصل)'}</span>
      </span>
    ) : status === 'connecting' || status === 'reconnecting' ? (
      <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400 bg-amber-50 px-2.5 py-1 text-[11px] font-black text-amber-800">
        <RefreshCw className="h-3 w-3 animate-spin" />
        <span>{status === 'connecting' ? 'جاري فتح الغرفة...' : 'إعادة الربط...'}</span>
      </span>
    ) : (
      <span className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1 text-[11px] font-black text-rose-700">
        <Wifi className="h-3 w-3" />
        <span>غير متصل</span>
      </span>
    );

  if (compact) {
    return (
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border-[1.5px] border-[#151B26] bg-[#EDE8F5] px-4 py-2.5 shadow-[3px_3px_0px_#151B26]">
        <div className="flex flex-wrap items-center gap-2">
          {statusBadge}
          <span className="inline-flex items-center gap-1 rounded-lg border border-[#151B26]/20 bg-white px-2.5 py-1 text-[11px] font-black text-[#151B26]">
            <Users className="h-3 w-3 text-[#0D7C66]" />
            <span>{onlineCount} متصل</span>
          </span>
          <span
            dir="ltr"
            className="rounded-lg border border-[#151B26]/20 bg-white px-2.5 py-1 font-mono text-xs font-black tracking-widest text-[#0D7C66]"
          >
            {roomCode}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {role === 'guest' && onSyncRequest && (
            <button
              type="button"
              onClick={onSyncRequest}
              className="btn-ghost-arena inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-black"
              title="مزامنة الغرفة يدوياً"
            >
              <RefreshCw className="h-3 w-3 text-[#0D7C66]" />
              <span>تحديث</span>
            </button>
          )}
          <button
            type="button"
            onClick={copyLink}
            className="btn-mint inline-flex items-center gap-1 rounded-lg px-3 py-1 text-[11px] font-black"
          >
            {copiedUrl ? <Check className="h-3 w-3" /> : <Link2 className="h-3 w-3" />}
            <span>{copiedUrl ? 'تم نسخ الرابط' : 'نسخ رابط الدعوة'}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl poster-card p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {statusBadge}
          <span className="inline-flex items-center gap-1 rounded-lg border border-[#151B26]/20 bg-[#F7F4ED] px-2.5 py-1 text-[11px] font-black text-[#151B26]">
            <Users className="h-3.5 w-3.5 text-[#0D7C66]" />
            <span>{onlineCount} جهاز متصل بالرابط</span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] font-extrabold text-slate-600">رمز الغرفة:</span>
          <span
            dir="ltr"
            className="rounded-xl border border-[#151B26] bg-[#E6F7F2] px-3 py-1 font-mono text-lg sm:text-xl font-black tracking-[0.2em] text-[#0D7C66]"
          >
            {roomCode}
          </span>
          <button
            type="button"
            onClick={copyCode}
            className="btn-ghost-arena inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-black"
          >
            {copiedCode ? <Check className="h-3.5 w-3.5 text-[#0D7C66]" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedCode ? 'نُسخ' : 'نسخ'}</span>
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 rounded-xl border border-[#151B26]/20 bg-[#F7F4ED] p-2.5">
        <div className="flex-1 min-w-0">
          <div className="text-[10px] font-extrabold text-slate-500 mb-0.5">
            رابط الدعوة المباشر لأصدقائك (يفتح نفس الغرفة على جوالاتهم فوراً):
          </div>
          <div dir="ltr" className="truncate font-mono text-xs font-bold text-[#151B26] select-all">
            {inviteUrl}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={copyLink}
            className="btn-mint inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black"
          >
            {copiedUrl ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
            <span>{copiedUrl ? 'تم النسخ!' : 'نسخ الرابط'}</span>
          </button>
          <button
            type="button"
            onClick={shareWhatsApp}
            className="inline-flex items-center gap-1.5 rounded-xl border-[1.5px] border-[#151B26] bg-[#25D366] px-3 py-2 text-xs font-black text-[#082414] hover:brightness-95 transition"
            title="مشاركة الرابط عبر واتساب"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>واتساب</span>
          </button>
        </div>
      </div>
    </div>
  );
};
