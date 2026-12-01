import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export type BadgeVariant =
  | 'default'
  | 'brand'
  | 'success'
  | 'warning'
  | 'critical'
  | 'info'
  | 'outline';

const VARIANTS: Record<BadgeVariant, string> = {
  default: 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]',
  brand: 'bg-[#EEF4F9] text-[#0C3B66] border-[#CFE0EE]',
  success: 'bg-[#EDF7F5] text-[#1F7A63] border-[#CBE9E2]',
  warning: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  critical: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
  info: 'bg-[#EEF4F9] text-[#0C3B66] border-[#CFE0EE]',
  outline: 'bg-white text-[#475569] border-[#CBD5E1]',
};

const DOT_COLORS: Record<BadgeVariant, string> = {
  default: 'bg-[#64748B]',
  brand: 'bg-[#0C3B66]',
  success: 'bg-[#2F8F7F]',
  warning: 'bg-[#D97706]',
  critical: 'bg-[#DC2626]',
  info: 'bg-[#0C3B66]',
  outline: 'bg-[#64748B]',
};

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  dot?: boolean;
}

export function Badge({
  variant = 'default',
  dot = false,
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] font-medium whitespace-nowrap',
        VARIANTS[variant],
        className,
      )}
      {...props}
    >
      {dot ? <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', DOT_COLORS[variant])} /> : null}
      {children}
    </span>
  );
}

/** Convenience mapper for risk / health / approval labels */
export function statusVariant(status: string): BadgeVariant {
  const s = status.toLowerCase();
  if (s === 'critical' || s === 'low stock' || s === 'stockout' || s === 'failed') return 'critical';
  if (s === 'high' || s === 'watch' || s === 'expiring' || s === 'warning' || s === 'pending' || s === 'modified') return 'warning';
  if (s === 'healthy' || s === 'approved' || s === 'valid' || s === 'low' || s === 'normal') return 'success';
  if (s.includes('category i') && !s.includes('ii')) return 'critical';
  if (s.includes('category ii') && !s.includes('iii')) return 'warning';
  return 'default';
}
