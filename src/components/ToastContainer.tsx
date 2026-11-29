import React from 'react';
import { CheckCircle2, Info, AlertTriangle, XCircle, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-5 left-5 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2rem)]"
      role="status"
      aria-label="إشعارات من أول"
    >
      {toasts.map((toast) => {
        const styles = {
          success: {
            bg: 'bg-[#0D7C66] text-white',
            icon: <CheckCircle2 className="h-4 w-4 text-[#A7F3D0] shrink-0" />,
          },
          info: {
            bg: 'bg-white text-[#151B26]',
            icon: <Info className="h-4 w-4 text-[#0D7C66] shrink-0" />,
          },
          warning: {
            bg: 'bg-[#FEF3C7] text-[#151B26]',
            icon: <AlertTriangle className="h-4 w-4 text-[#B45309] shrink-0" />,
          },
          error: {
            bg: 'bg-[#D6452D] text-white',
            icon: <XCircle className="h-4 w-4 text-white shrink-0" />,
          },
        }[toast.variant];

        return (
          <div
            key={toast.id}
            className={`animate-pop-in flex items-center gap-3 rounded-xl border-[1.5px] border-[#151B26] ${styles.bg} px-4 py-3 text-xs sm:text-sm font-bold shadow-[4px_4px_0px_#151B26]`}
          >
            {styles.icon}
            <span className="flex-1 leading-relaxed">{toast.text}</span>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="opacity-75 hover:opacity-100 transition"
              aria-label="إغلاق"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
