import type { ReactNode } from 'react';
import { Inbox } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-lg border border-dashed border-[#CBD5E1] bg-[#F6F8FA] px-6 py-10 text-center',
        className,
      )}
    >
      <div className="h-10 w-10 rounded-lg bg-white border border-[#E2E8F0] flex items-center justify-center text-[#64748B] mb-3">
        {icon ?? <Inbox className="h-5 w-5" />}
      </div>
      <h4 className="font-display text-sm font-semibold text-[#0F172A]">{title}</h4>
      {description ? <p className="mt-1 text-xs text-[#64748B] max-w-md">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
