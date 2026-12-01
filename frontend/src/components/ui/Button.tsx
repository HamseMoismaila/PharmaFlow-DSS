import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ButtonVariant = 'primary' | 'dark' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-[#0C3B66] text-white border-[#0C3B66] hover:bg-[#082B4B] active:bg-[#082B4B]',
  dark: 'bg-[#082B4B] text-white border-[#082B4B] hover:bg-[#062038]',
  secondary: 'bg-white text-[#1E293B] border-[#E2E8F0] hover:bg-[#F6F8FA] hover:border-[#CBD5E1]',
  ghost: 'bg-transparent text-[#475569] border-transparent hover:bg-[#F1F5F9] hover:text-[#0F172A]',
  danger: 'bg-[#B91C1C] text-white border-[#B91C1C] hover:bg-[#991B1B]',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 px-2.5 text-xs gap-1.5',
  md: 'h-9 px-3.5 text-xs font-medium gap-1.5',
  lg: 'h-10 px-4 text-sm font-medium gap-2',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  loading = false,
  icon,
  disabled,
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center rounded-md border font-medium transition-colors',
        'focus:outline-none focus:ring-2 focus:ring-[#0C3B66]/20 disabled:opacity-50 disabled:pointer-events-none',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    >
      {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" /> : icon ? <span className="shrink-0">{icon}</span> : null}
      {children}
    </button>
  );
}
