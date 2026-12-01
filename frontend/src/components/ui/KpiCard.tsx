import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type KpiTone = 'brand' | 'teal' | 'neutral' | 'warning' | 'critical' | 'info';

const TONE_ICON: Record<KpiTone, string> = {
  brand: 'bg-[#EEF4F9] text-[#0C3B66] border-[#DCE9F4]',
  teal: 'bg-[#EDF7F5] text-[#2F8F7F] border-[#D4EEEA]',
  neutral: 'bg-[#F6F8FA] text-[#475569] border-[#E2E8F0]',
  warning: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  critical: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
  info: 'bg-[#EEF4F9] text-[#0C3B66] border-[#DCE9F4]',
};

const DELTA_TONE: Record<'positive' | 'negative' | 'neutral', string> = {
  positive: 'bg-[#EDF7F5] text-[#1F7A63] border-[#CBE9E2]',
  negative: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
  neutral: 'bg-[#F6F8FA] text-[#64748B] border-[#E2E8F0]',
};

export interface KpiCardProps {
  label: string;
  value: string | number;
  subtitle?: string;
  icon?: ReactNode;
  tone?: KpiTone;
  delta?: string;
  deltaType?: 'positive' | 'negative' | 'neutral';
  className?: string;
  onClick?: () => void;
}

export function KpiCard({
  label,
  value,
  subtitle,
  icon,
  tone = 'brand',
  delta,
  deltaType = 'neutral',
  className,
  onClick,
}: KpiCardProps) {
  return (
    <div
      onClick={onClick}
      className={cn(
        'bg-white border border-[#E2E8F0] rounded-lg p-4 shadow-card transition-colors',
        onClick && 'cursor-pointer hover:border-[#0C3B66]/35',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-[#64748B] leading-snug">{label}</span>
        {icon ? (
          <div
            className={cn(
              'h-7 w-7 rounded-md border flex items-center justify-center shrink-0',
              TONE_ICON[tone],
            )}
          >
            {icon}
          </div>
        ) : null}
      </div>
      <div className="mt-2.5 flex items-baseline gap-2 flex-wrap">
        <span className="text-[22px] font-semibold text-[#0F172A] tracking-[-0.02em] tabular-nums leading-none">
          {value}
        </span>
        {delta ? (
          <span
            className={cn(
              'inline-flex items-center px-1.5 py-0.5 rounded border text-[11px] font-medium tabular-nums',
              DELTA_TONE[deltaType],
            )}
          >
            {delta}
          </span>
        ) : null}
      </div>
      {subtitle ? (
        <p className="mt-1.5 text-[11px] text-[#64748B] truncate">{subtitle}</p>
      ) : null}
    </div>
  );
}
