import React, { createContext, useContext, useState, useCallback } from 'react';
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
}

export interface ToastMethods {
  success: (message: string) => void;
  error: (message: string) => void;
  warning: (message: string) => void;
  info: (message: string) => void;
}

interface ToastContextType extends ToastMethods {
  toast: ToastMethods;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback((message: string, type: ToastType = 'info') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, message, type }]);

    // Auto dismiss after 4 seconds
    setTimeout(() => {
      removeToast(id);
    }, 4000);
  }, [removeToast]);

  const toastMethods = {
    success: (msg: string) => addToast(msg, 'success'),
    error: (msg: string) => addToast(msg, 'error'),
    warning: (msg: string) => addToast(msg, 'warning'),
    info: (msg: string) => addToast(msg, 'info'),
  };

  return (
    <ToastContext.Provider value={{ ...toastMethods, toast: toastMethods }}>
      {children}
      {/* Toast Notification Container matching CRM theme tokens */}
      <div className="fixed top-4 right-4 z-[9999] pointer-events-none flex flex-col space-y-2.5 max-w-sm sm:max-w-md w-full px-3">
        {toasts.map((t) => {
          let styles = 'bg-slate-900 text-white border-l-slate-400';
          let Icon = Info;
          let iconColor = 'text-slate-300';

          if (t.type === 'success') {
            styles = 'bg-emerald-50 text-emerald-950 border-l-emerald-600 border border-emerald-200/80 shadow-[0_12px_28px_rgba(16,185,129,0.15)]';
            Icon = CheckCircle2;
            iconColor = 'text-emerald-600';
          } else if (t.type === 'error') {
            styles = 'bg-rose-50 text-rose-950 border-l-rose-600 border border-rose-200/80 shadow-[0_12px_28px_rgba(239,68,68,0.15)]';
            Icon = AlertCircle;
            iconColor = 'text-rose-600';
          } else if (t.type === 'warning') {
            styles = 'bg-amber-50 text-amber-950 border-l-amber-500 border border-amber-200/80 shadow-[0_12px_28px_rgba(245,158,11,0.15)]';
            Icon = AlertTriangle;
            iconColor = 'text-amber-600';
          } else {
            styles = 'bg-slate-900 text-white border-l-blue-500 shadow-[0_12px_28px_rgba(15,23,42,0.25)]';
            Icon = Info;
            iconColor = 'text-blue-400';
          }

          return (
            <div
              key={t.id}
              className={`pointer-events-auto p-3.5 pl-4 rounded-xl border-l-[5px] text-xs font-semibold leading-relaxed flex items-start justify-between gap-3 transition-all transform animate-in slide-in-from-right duration-200 ${styles}`}
              role="status"
            >
              <div className="flex items-start gap-2.5 flex-1 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} />
                <span className="break-words whitespace-pre-wrap">{t.message}</span>
              </div>
              <button
                onClick={() => removeToast(t.id)}
                className="text-slate-400 hover:text-slate-600 p-0.5 rounded transition-colors shrink-0"
                aria-label="Close"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};

