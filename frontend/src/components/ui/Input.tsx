import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  icon?: ReactNode;
  containerClassName?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ icon, className, containerClassName, ...props }, ref) => {
    if (!icon) {
      return (
        <input
          ref={ref}
          className={cn(
            'h-9 w-full rounded-md border border-[#E2E8F0] bg-white px-3 text-xs text-[#0F172A]',
            'placeholder:text-[#94A3B8] focus:outline-none focus:border-[#0C3B66] focus:ring-2 focus:ring-[#0C3B66]/15',
            'disabled:bg-[#F6F8FA] disabled:text-[#94A3B8]',
            className,
          )}
          {...props}
        />
      );
    }
    return (
      <div className={cn('relative flex items-center', containerClassName)}>
        <span className="pointer-events-none absolute left-2.5 text-[#94A3B8] flex items-center">
          {icon}
        </span>
        <input
          ref={ref}
          className={cn(
            'h-9 w-full rounded-md border border-[#E2E8F0] bg-white pl-8 pr-3 text-xs text-[#0F172A]',
            'placeholder:text-[#94A3B8] focus:outline-none focus:border-[#0C3B66] focus:ring-2 focus:ring-[#0C3B66]/15',
            'disabled:bg-[#F6F8FA] disabled:text-[#94A3B8]',
            className,
          )}
          {...props}
        />
      </div>
    );
  },
);
Input.displayName = 'Input';
