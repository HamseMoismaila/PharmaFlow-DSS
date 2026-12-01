import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  widthClassName?: string;
  footer?: ReactNode;
  children: ReactNode;
}

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  widthClassName = 'max-w-xl',
  footer,
  children,
}: DrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-[#0F172A]/30 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        className={cn(
          'relative z-10 flex h-full w-full flex-col bg-white border-l border-[#E2E8F0] shadow-pop',
          widthClassName,
        )}
      >
        <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-[#E2E8F0] bg-[#F6F8FA]">
          <div className="min-w-0">
            <h2 className="font-display text-[15px] font-semibold text-[#0F172A] leading-snug">{title}</h2>
            {subtitle ? <div className="mt-0.5 text-xs text-[#64748B]">{subtitle}</div> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="rounded-md p-1.5 text-[#64748B] hover:bg-[#E2E8F0]/70 hover:text-[#0F172A] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>

        {footer ? (
          <div className="px-6 py-3.5 border-t border-[#E2E8F0] bg-[#F6F8FA] flex items-center justify-end gap-2">
            {footer}
          </div>
        ) : null}
      </aside>
    </div>
  );
}
