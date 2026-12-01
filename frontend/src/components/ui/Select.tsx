import { forwardRef, type SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  options?: SelectOption[];
  containerClassName?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ options, children, className, containerClassName, ...props }, ref) => (
    <div className={cn('relative inline-flex items-center w-full', containerClassName)}>
      <select
        ref={ref}
        className={cn(
          'h-9 w-full appearance-none rounded-md border border-[#E2E8F0] bg-white pl-3 pr-8 text-xs text-[#0F172A]',
          'focus:outline-none focus:border-[#0C3B66] focus:ring-2 focus:ring-[#0C3B66]/15',
          'disabled:bg-[#F6F8FA] disabled:text-[#94A3B8]',
          className,
        )}
        {...props}
      >
        {options
          ? options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))
          : children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-[#64748B]" />
    </div>
  ),
);
Select.displayName = 'Select';
