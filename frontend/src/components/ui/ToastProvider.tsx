import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ToastTone = 'success' | 'warning' | 'error' | 'info';

export interface ToastInput {
  title: string;
  description?: string;
  tone?: ToastTone;
  durationMs?: number;
}

interface ToastItem extends Required<Pick<ToastInput, 'title' | 'tone'>> {
  id: number;
  description?: string;
}

interface ToastContextValue {
  toast: (input: ToastInput) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TONE_STYLE: Record<ToastTone, { box: string; icon: ReactNode }> = {
  success: {
    box: 'border-[#CBE9E2] bg-white text-[#1F7A63]',
    icon: <CheckCircle2 className="h-4 w-4 text-[#2F8F7F] shrink-0" />,
  },
  warning: {
    box: 'border-[#FDE68A] bg-white text-[#92400E]',
    icon: <AlertTriangle className="h-4 w-4 text-[#D97706] shrink-0" />,
  },
  error: {
    box: 'border-[#FECACA] bg-white text-[#991B1B]',
    icon: <XCircle className="h-4 w-4 text-[#DC2626] shrink-0" />,
  },
  info: {
    box: 'border-[#CFE0EE] bg-white text-[#0C3B66]',
    icon: <Info className="h-4 w-4 text-[#0C3B66] shrink-0" />,
  },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    ({ title, description, tone = 'info', durationMs = 3800 }: ToastInput) => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setItems((prev) => [...prev.slice(-4), { id, title, description, tone }]);
      window.setTimeout(() => dismiss(id), durationMs);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 w-full max-w-sm pointer-events-none px-4 sm:px-0"
      >
        {items.map((t) => {
          const style = TONE_STYLE[t.tone];
          return (
            <div
              key={t.id}
              className={cn(
                'pointer-events-auto flex items-start gap-2.5 rounded-lg border px-3.5 py-3 shadow-pop',
                style.box,
              )}
            >
              <div className="mt-0.5">{style.icon}</div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[#0F172A]">{t.title}</p>
                {t.description ? (
                  <p className="mt-0.5 text-[11px] text-[#64748B] leading-snug">{t.description}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                className="text-[#94A3B8] hover:text-[#475569] p-0.5"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      toast: (input: ToastInput) => {
        if (import.meta.env.DEV) console.info('[Toast]', input.title, input.description);
      },
    };
  }
  return ctx;
}
